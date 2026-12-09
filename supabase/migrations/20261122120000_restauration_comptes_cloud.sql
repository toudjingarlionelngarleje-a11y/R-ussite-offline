-- ============================================================================
-- Nova Éducation — v75.1 : réinsertion des anciens comptes sauvegardés au Cloud
-- ============================================================================
-- Les 9 profils historiques étaient bien présents dans `user_profiles`, mais
-- AUCUN n’avait d’identité d’authentification : après le verrouillage v75.0
-- (RLS par `auth.uid()`), ils étaient donc invisibles et non connectables.
--
-- Cette migration recrée, pour chaque compte réel, une identité GoTrue
-- (e-mail confirmé) avec un mot de passe technique aléatoire, puis rattache
-- les données au compte (`owner_uid`). L’élève conserve SON mot de passe :
-- `login_or_provision` vérifie l’empreinte PBKDF2 en base, réécrit l’empreinte
-- bcrypt de GoTrue et ouvre la session.
-- ============================================================================

-- 0. Sauvegardes de comptes de test internes, jamais de vrais élèves --------
delete from public.account_backups
 where lower(email) in (
   'qa-sec@example.com', 'qa-sec3@example.com', 'other-qa@example.com',
   'qa-test@hors-ligne.reussite.local'
 );

-- 1. Réinsertion rejouable d’un compte -------------------------------------
create or replace function public.restore_cloud_account(p_email text, p_name text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
  v_created boolean := false;
  v_identity jsonb;
begin
  if v_email = '' then return jsonb_build_object('ok', false, 'error', 'email_vide'); end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      crypt(encode(gen_random_bytes(24), 'hex'), gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', coalesce(p_name, '')),
      '', '', '', ''
    );

    v_identity := jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true);
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid, v_identity, 'email', now(), now(), now());

    v_created := true;
  end if;

  perform public.claim_account_rows(v_uid, v_email);

  return jsonb_build_object('ok', true, 'uid', v_uid, 'cree', v_created);
end $$;
revoke all on function public.restore_cloud_account(text, text) from anon, authenticated;

-- 2. Les comptes réellement joignables (adresses valides) -------------------
select public.restore_cloud_account('toudjingarlionelngarleje@gmail.com', 'Toudjingar Lionel');
select public.restore_cloud_account('moudamanekob@gmail.com', 'Moon');
select public.restore_cloud_account('mariam2dingamro@gmail.com', 'Mariam Christelle');
select public.restore_cloud_account('myambayekoubia@gmail.com', 'Koubia');
select public.restore_cloud_account('ngarbayeadiel@icloud.com', 'AdielX');
select public.restore_cloud_account('salimata@koudorgmail.com', 'Koudor salimata');
select public.restore_cloud_account('kapukakipela@gmail.com', 'Kipela');

-- 3. Rôle du propriétaire --------------------------------------------------
update public.user_profiles
   set role = 'owner', plan = 'premium'
 where lower(email) = 'toudjingarlionelngarleje@gmail.com';

-- 4. Données orphelines rattachées par `profile_id` ------------------------
update public.study_sessions s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.personal_notes s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.flashcard_reviews s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.error_reports s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.active_method_sessions s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.security_audit_logs s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;
update public.payment_orders s set owner_uid = p.owner_uid
  from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null and p.owner_uid is not null;

-- 5. Réclamation automatique après une connexion Google / un lien magique --
create or replace function public.claim_my_rows()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_lignes int := 0;
begin
  if v_uid is null or v_email = '' then
    return jsonb_build_object('ok', false, 'error', 'non_connecte');
  end if;
  perform public.claim_account_rows(v_uid, v_email);
  select count(*) into v_lignes from public.user_profiles where owner_uid = v_uid;
  return jsonb_build_object('ok', true, 'profils', v_lignes);
end $$;
revoke all on function public.claim_my_rows() from anon;
grant execute on function public.claim_my_rows() to authenticated;

-- 6. Outil de maintenance : accès temporaire à un compte sans mot de passe --
--    (réservé au service : `revoke` total ci-dessous ; jamais appelable par
--    un navigateur). L’élève remplace ensuite ce mot de passe dans l’app.
create or replace function public._set_temp_password(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(btrim(p_email));
  v_salt bytea := gen_random_bytes(16);
  v_hash text;
  v_user int := 0;
  v_profile int := 0;
begin
  v_hash := 'pbkdf2$120000$' || encode(v_salt, 'hex') || '$'
            || encode(public.pbkdf2_sha256(p_password, v_salt, 120000), 'hex');

  update auth.users
     set encrypted_password = crypt(p_password, gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where lower(email) = v_email;
  get diagnostics v_user = row_count;

  update public.user_profiles
     set password_hash = v_hash, updated_at = now()
   where lower(email) = v_email;
  get diagnostics v_profile = row_count;

  return jsonb_build_object('ok', v_user = 1 and v_profile = 1, 'compte', v_user, 'profil', v_profile);
end $$;
revoke all on function public._set_temp_password(text, text) from anon, authenticated;
