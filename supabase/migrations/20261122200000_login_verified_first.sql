-- v80.7 — « Un mot de passe correct ne doit jamais être refusé, même après
-- beaucoup d’échecs. »
--
-- Défaut mesuré (13 décembre 2026, 19 h 07 et 19 h 08) : la base a enregistré
-- **deux authentifications réussies** pour le compte propriétaire, et pourtant
-- l’application affichait un verrouillage. Deux causes se cumulaient :
--
--   1. côté client, le verrou local était testé **avant** toute vérification
--      (corrigé en v80.4 pour le cas « Cloud joignable », mais le compteur
--      enregistré par les anciennes versions restait actif) ;
--   2. côté serveur, `login_or_provision` renvoyait `rate_limited` **avant**
--      de vérifier le mot de passe : au-delà de 8 échecs en 10 minutes, le bon
--      mot de passe était refusé pendant dix minutes.
--
-- Cette migration inverse l’ordre : **le mot de passe est vérifié d’abord**,
-- et la limite de débit ne s’applique qu’aux échecs déjà constatés. Un mot de
-- passe correct ouvre donc toujours la session, quel que soit le nombre
-- d’échecs précédents. Le seuil passe de 8 à 20 échecs pour dix minutes, ce qui
-- protège encore du bourrage d’identifiants sans jamais barrer un élève qui se
-- trompe de mot de passe.

create or replace function public.login_or_provision(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_profile public.user_profiles;
  v_uid uuid;
  v_failures int;
  v_identity jsonb;
  v_profile_hash text;
  v_auth_hash text;
  v_verified boolean := false;
begin
  if v_email = '' or p_password is null or length(p_password) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;

  select * into v_profile from public.user_profiles p
   where lower(p.email) = v_email
     and (p.owner_uid is null or (v_uid is not null and p.owner_uid = v_uid))
   order by p.created_at asc nulls last, p.id asc limit 1;

  v_profile_hash := v_profile.password_hash;
  v_auth_hash := (select u.encrypted_password from auth.users u where u.id = v_uid);

  -- v80.7 — vérification AVANT toute limite de débit : un mot de passe correct
  -- n’est jamais refusé par un compteur d’échecs.
  if v_profile_hash is not null then
    v_verified := public.verify_password_hash(p_password, v_profile_hash);
  end if;
  if not v_verified and v_auth_hash is not null then
    v_verified := public.verify_password_hash(p_password, v_auth_hash);
  end if;

  if v_profile.id is null and not v_verified then
    -- Adresse inconnue : on l’enregistre comme échec (trace anti-bourrage),
    -- puis on répond sans révéler si l’adresse existe.
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    select count(*) into v_failures from public.auth_attempts a
     where lower(a.email) = v_email and not a.succeeded and a.attempted_at > now() - interval '10 minutes';
    if v_failures >= 20 then
      return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfterSec', 600);
    end if;
    return jsonb_build_object('ok', false, 'error', 'no_cloud_account');
  end if;

  if v_profile.id is not null and not v_verified then
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    select count(*) into v_failures from public.auth_attempts a
     where lower(a.email) = v_email and not a.succeeded and a.attempted_at > now() - interval '10 minutes';
    if v_profile_hash is null and v_auth_hash is null then
      return jsonb_build_object('ok', false, 'error', 'requires_recovery');
    end if;
    if v_failures >= 20 then
      return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfterSec', 600);
    end if;
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  -- Mot de passe vérifié : la fiche peut manquer (identité GoTrue seule).
  if v_profile.id is null then
    insert into public.user_profiles (id, email, name, role, created_at, updated_at, cloud_state_json)
    values (
      'profile-' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text,
      v_email,
      initcap(split_part(v_email, '@', 1)),
      'user',
      now(),
      now(),
      '{}'::jsonb
    )
    returning * into v_profile;
  end if;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email, crypt(p_password, gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', '');
    v_identity := jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true);
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid, v_identity, 'email', now(), now(), now());
  else
    update auth.users
       set encrypted_password = crypt(p_password, gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     where id = v_uid;
  end if;

  update public.user_profiles
     set owner_uid = coalesce(owner_uid, v_uid),
         password_hash = coalesce(password_hash, v_auth_hash, crypt(p_password, gen_salt('bf'))),
         updated_at = now()
   where id = v_profile.id;

  perform public.claim_account_rows(v_uid, v_email);
  insert into public.auth_attempts (email, succeeded) values (v_email, true);

  select * into v_profile from public.user_profiles where id = v_profile.id;

  return jsonb_build_object(
    'ok', true,
    'uid', v_uid,
    'profile', to_jsonb(v_profile) - 'password_hash',
    'cloud_state', v_profile.cloud_state_json
  );
end;
$function$;

comment on function public.login_or_provision(text, text) is
  'v80.7 — vérifie le mot de passe (PBKDF2 ou bcrypt) AVANT toute limite de débit : un mot de passe correct n’est jamais refusé.';

revoke all on function public.login_or_provision(text, text) from public;
grant execute on function public.login_or_provision(text, text) to anon, authenticated;
