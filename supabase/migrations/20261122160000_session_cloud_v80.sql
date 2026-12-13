-- v80.0 — « Ça ne marche toujours pas » : le mot de passe était bon, la
-- session ne s’ouvrait pas.
--
-- Mesure du 13 décembre 2026 : `auth_attempts` enregistrait cinq connexions
-- **réussies** pour le compte Propriétaire pendant que l’application affichait
-- « 5 échecs détectés : compte temporairement verrouillé ». En cause :
-- `login_or_provision` vérifiait bien l’empreinte PBKDF2 stockée en base, mais
-- ne réécrivait **pas** l’empreinte bcrypt de GoTrue pour une identité déjà
-- existante. Le `signInWithPassword` qui suit échouait donc, aucun jeton n’était
-- obtenu, la table `user_profiles` restait illisible (RLS) : l’application
-- croyait à un mauvais mot de passe et comptait un échec.
--
-- Trois corrections, dans la même fonction :
--   1. l’empreinte bcrypt de GoTrue est resynchronisée après vérification ;
--   2. la réponse porte la fiche (`profile`, sans hash) et la progression
--      (`cloud_state`) : même si aucun jeton ne sort, la connexion reste
--      possible et le compte n’est pas vide ;
--   3. rien d’autre ne change : la vérification du mot de passe, la limite de
--      tentatives et le rattachement des lignes (`claim_account_rows`) sont
--      identiques.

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
begin
  if v_email = '' or p_password is null or length(p_password) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  select count(*) into v_failures
    from public.auth_attempts a
   where lower(a.email) = v_email and not a.succeeded and a.attempted_at > now() - interval '10 minutes';
  if v_failures >= 8 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfterSec', 600);
  end if;

  select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;

  select * into v_profile
    from public.user_profiles p
   where lower(p.email) = v_email
     and (p.owner_uid is null or (v_uid is not null and p.owner_uid = v_uid))
   order by p.created_at asc nulls last, p.id asc
   limit 1;

  if v_profile.id is null then
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    return jsonb_build_object('ok', false, 'error', 'no_cloud_account');
  end if;

  if v_profile.password_hash is null then
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    return jsonb_build_object('ok', false, 'error', 'requires_recovery');
  end if;

  if not public.verify_pbkdf2(p_password, v_profile.password_hash) then
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      crypt(p_password, gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
    );

    v_identity := jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true);
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid, v_identity, 'email', now(), now(), now());
  else
    -- v80.0 : l’empreinte bcrypt suivait l’ancien mot de passe (ou un mot de
    -- passe technique) ; sans cette réécriture, `signInWithPassword` échouait
    -- alors que le mot de passe venait d’être vérifié.
    update auth.users
       set encrypted_password = crypt(p_password, gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     where id = v_uid;
  end if;

  perform public.claim_account_rows(v_uid, v_email);
  insert into public.auth_attempts (email, succeeded) values (v_email, true);

  return jsonb_build_object(
    'ok', true,
    'uid', v_uid,
    'profile', to_jsonb(v_profile) - 'password_hash',
    'cloud_state', v_profile.cloud_state_json
  );
end;
$function$;
