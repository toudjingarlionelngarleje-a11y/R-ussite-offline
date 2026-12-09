-- ============================================================================
-- Nova Éducation — v75.0 SE-01 : verrouillage de la base et authentification
-- ============================================================================
-- Ce fichier reproduit EXACTEMENT l’état appliqué en production le 22/11/2026
-- (projet Supabase bfccjtyaoiubvlpflyee). Il est idempotent : on peut le
-- rejouer sans casser les données existantes.
--
-- Avant : la table `user_profiles` était lisible ET modifiable par quiconque
-- possédait la clé publique (anon) — e-mails, empreintes de mots de passe,
-- secrets 2FA, rôles et plans de TOUS les comptes. Aucune table ne forçait la
-- RLS.
--
-- Après : chaque ligne appartient à `auth.uid()`. Le rôle « propriétaire » est
-- décidé côté serveur (table `app_owners` + `is_owner()`), jamais par une
-- valeur envoyée par le navigateur. La vérification des mots de passe a lieu
-- en base (`verify_pbkdf2`) ou chez GoTrue (bcrypt), plus jamais dans le
-- navigateur.
-- ============================================================================

-- 0. Propriétaires ----------------------------------------------------------
create table if not exists public.app_owners (
  email text primary key,
  created_at timestamptz not null default now()
);
insert into public.app_owners (email)
values ('toudjingarlionelngarleje@gmail.com')
on conflict (email) do nothing;

alter table public.app_owners enable row level security;
alter table public.app_owners force row level security;
revoke all on public.app_owners from anon, authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from auth.users u
    join public.app_owners o on lower(o.email) = lower(u.email)
    where u.id = auth.uid()
  )
$$;
revoke all on function public.is_owner() from anon;
grant execute on function public.is_owner() to authenticated;

-- 1. Colonne de propriété ---------------------------------------------------
alter table public.user_profiles add column if not exists owner_uid uuid default auth.uid();
alter table public.study_sessions add column if not exists owner_uid uuid default auth.uid();
alter table public.personal_notes add column if not exists owner_uid uuid default auth.uid();
alter table public.flashcard_reviews add column if not exists owner_uid uuid default auth.uid();
alter table public.error_reports add column if not exists owner_uid uuid default auth.uid();
alter table public.active_method_sessions add column if not exists owner_uid uuid default auth.uid();
alter table public.security_audit_logs add column if not exists owner_uid uuid default auth.uid();
alter table public.payment_orders add column if not exists owner_uid uuid default auth.uid();
alter table public.teacher_contents add column if not exists owner_uid uuid default auth.uid();

-- 2. Rattachement des lignes existantes ------------------------------------
create or replace function public.claim_account_rows(p_uid uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.user_profiles set owner_uid = p_uid
   where owner_uid is null and lower(email) = lower(p_email);

  update public.study_sessions s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.personal_notes s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.flashcard_reviews s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.error_reports s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.active_method_sessions s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.security_audit_logs s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
  update public.payment_orders s set owner_uid = p.owner_uid
    from public.user_profiles p where s.profile_id = p.id and s.owner_uid is null;
end $$;
revoke all on function public.claim_account_rows(uuid, text) from anon, authenticated;

update public.user_profiles p set owner_uid = u.id
  from auth.users u where p.owner_uid is null and lower(p.email) = lower(u.email);

-- 3. Anciennes politiques permissives --------------------------------------
drop policy if exists "Allow offline sync user_profiles" on public.user_profiles;
drop policy if exists "Allow offline sync study_sessions" on public.study_sessions;
drop policy if exists "Allow offline sync personal_notes" on public.personal_notes;
drop policy if exists "Allow offline sync flashcard_reviews" on public.flashcard_reviews;
drop policy if exists "Allow offline sync error_reports" on public.error_reports;
drop policy if exists "active_method_sessions_select_all" on public.active_method_sessions;
drop policy if exists "active_method_sessions_insert_all" on public.active_method_sessions;
drop policy if exists "active_method_sessions_update_all" on public.active_method_sessions;
drop policy if exists "Allow offline sync teaching_contents" on public.teacher_contents;
drop policy if exists "Allow offline sync teacher_contents" on public.teacher_contents;
drop policy if exists "Allow offline sync payment_orders" on public.payment_orders;
drop policy if exists "allow_select_security_audit_logs" on public.security_audit_logs;
drop policy if exists "allow_insert_security_audit_logs" on public.security_audit_logs;
drop policy if exists "allow_read_owner_settings" on public.app_owner_settings;
drop policy if exists "allow_upsert_owner_settings" on public.app_owner_settings;
drop policy if exists "Public read catalog_releases" on public.catalog_releases;

-- 4. Politiques strictes ----------------------------------------------------
create policy user_profiles_own_select on public.user_profiles
  for select to authenticated using (owner_uid = auth.uid() or public.is_owner());
create policy user_profiles_own_insert on public.user_profiles
  for insert to authenticated with check (owner_uid = auth.uid());
create policy user_profiles_own_update on public.user_profiles
  for update to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy user_profiles_own_delete on public.user_profiles
  for delete to authenticated using (owner_uid = auth.uid());

create policy study_sessions_own on public.study_sessions
  for all to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy personal_notes_own on public.personal_notes
  for all to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy flashcard_reviews_own on public.flashcard_reviews
  for all to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy error_reports_own on public.error_reports
  for all to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy active_method_sessions_own on public.active_method_sessions
  for all to authenticated using (owner_uid = auth.uid()) with check (owner_uid = auth.uid());
create policy security_audit_logs_own_select on public.security_audit_logs
  for select to authenticated using (owner_uid = auth.uid() or public.is_owner());
create policy security_audit_logs_own_insert on public.security_audit_logs
  for insert to authenticated with check (owner_uid = auth.uid());

create policy teacher_contents_read on public.teacher_contents
  for select to authenticated using (true);
create policy teacher_contents_own_write on public.teacher_contents
  for insert to authenticated with check (owner_uid = auth.uid());
create policy teacher_contents_own_update on public.teacher_contents
  for update to authenticated using (owner_uid = auth.uid() or public.is_owner())
  with check (owner_uid = auth.uid() or public.is_owner());
create policy teacher_contents_own_delete on public.teacher_contents
  for delete to authenticated using (owner_uid = auth.uid() or public.is_owner());

create policy payment_orders_own_select on public.payment_orders
  for select to authenticated using (owner_uid = auth.uid() or public.is_owner());
create policy payment_orders_own_insert on public.payment_orders
  for insert to authenticated with check (owner_uid = auth.uid());
create policy payment_orders_owner_update on public.payment_orders
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

create policy app_owner_settings_read on public.app_owner_settings
  for select to anon, authenticated using (true);
create policy app_owner_settings_owner_write on public.app_owner_settings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy catalog_releases_public_read on public.catalog_releases
  for select to anon, authenticated using (true);

alter table public.account_backups enable row level security;
alter table public.account_backups force row level security;
revoke all on public.account_backups from anon, authenticated;

-- 4bis. RLS forcée sur TOUTES les tables (défense en profondeur) ------------
-- Les fonctions SECURITY DEFINER appartiennent au superutilisateur `postgres`,
-- qui conserve son droit de bypass : le provisionnement continue de fonctionner.
alter table public.user_profiles force row level security;
alter table public.study_sessions force row level security;
alter table public.personal_notes force row level security;
alter table public.flashcard_reviews force row level security;
alter table public.error_reports force row level security;
alter table public.active_method_sessions force row level security;
alter table public.security_audit_logs force row level security;
alter table public.payment_orders force row level security;
alter table public.teacher_contents force row level security;
alter table public.app_owner_settings force row level security;
alter table public.premium_prices force row level security;
alter table public.catalog_releases force row level security;
alter table public.class_levels_catalog force row level security;

-- 5. Plus aucun droit direct pour les visiteurs non connectés ---------------
revoke insert, update, delete on public.user_profiles from anon;
revoke insert, update, delete on public.study_sessions from anon;
revoke insert, update, delete on public.personal_notes from anon;
revoke insert, update, delete on public.flashcard_reviews from anon;
revoke insert, update, delete on public.error_reports from anon;
revoke insert, update, delete on public.active_method_sessions from anon;
revoke insert, update, delete on public.security_audit_logs from anon;
revoke insert, update, delete on public.payment_orders from anon;
revoke insert, update, delete on public.teacher_contents from anon;
revoke select on public.user_profiles from anon;
revoke select on public.study_sessions from anon;
revoke select on public.personal_notes from anon;
revoke select on public.flashcard_reviews from anon;
revoke select on public.payment_orders from anon;
revoke select on public.security_audit_logs from anon;
revoke select on public.active_method_sessions from anon;
revoke select on public.error_reports from anon;
revoke select on public.teacher_contents from anon;

-- 6. Vérification PBKDF2 côté serveur ---------------------------------------
create extension if not exists pgcrypto with schema extensions;

create or replace function public._hmac_chunk(b bytea, i int)
returns bigint language sql immutable
as $$
  select (('x' || encode(substring(b from (i * 8 + 1) for 8), 'hex'))::bit(64)::bigint)
$$;

create or replace function public.pbkdf2_sha256(p_password text, p_salt bytea, p_iterations int)
returns bytea
language plpgsql immutable
set search_path = public, extensions
as $$
declare
  u bytea;
  a0 bigint; a1 bigint; a2 bigint; a3 bigint;
  b0 bigint; b1 bigint; b2 bigint; b3 bigint;
  i int;
  k bytea := p_password::bytea;
begin
  u := hmac(p_salt || '\x00000001'::bytea, k, 'sha256');
  a0 := public._hmac_chunk(u, 0); a1 := public._hmac_chunk(u, 1);
  a2 := public._hmac_chunk(u, 2); a3 := public._hmac_chunk(u, 3);
  for i in 2..p_iterations loop
    u := hmac(u, k, 'sha256');
    b0 := public._hmac_chunk(u, 0); b1 := public._hmac_chunk(u, 1);
    b2 := public._hmac_chunk(u, 2); b3 := public._hmac_chunk(u, 3);
    a0 := a0 # b0; a1 := a1 # b1; a2 := a2 # b2; a3 := a3 # b3;
  end loop;
  return int8send(a0) || int8send(a1) || int8send(a2) || int8send(a3);
end $$;

create or replace function public.verify_pbkdf2(p_password text, p_stored text)
returns boolean
language plpgsql immutable
set search_path = public, extensions
as $$
declare
  parts text[];
begin
  if p_stored is null or p_stored not like 'pbkdf2$%' then return false; end if;
  parts := string_to_array(p_stored, '$');
  if array_length(parts, 1) <> 4 then return false; end if;
  return public.pbkdf2_sha256(p_password, decode(parts[3], 'hex'), parts[2]::int)
         = decode(parts[4], 'hex');
end $$;

revoke all on function public.pbkdf2_sha256(text, bytea, int) from anon, authenticated;
revoke all on function public.verify_pbkdf2(text, text) from anon, authenticated;
revoke all on function public._hmac_chunk(bytea, int) from anon, authenticated;

-- 7. Connexion vérifiée côté serveur + provisionnement de l’identité --------
create table if not exists public.auth_attempts (
  id bigserial primary key,
  email text not null,
  succeeded boolean not null default false,
  attempted_at timestamptz not null default now()
);
alter table public.auth_attempts enable row level security;
alter table public.auth_attempts force row level security;
revoke all on public.auth_attempts from anon, authenticated;
create index if not exists auth_attempts_email_time on public.auth_attempts (lower(email), attempted_at desc);

create or replace function public.login_or_provision(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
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
   where lower(a.email) = v_email and not a.succeeded
     and a.attempted_at > now() - interval '10 minutes';
  if v_failures >= 8 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfterSec', 600);
  end if;

  select * into v_profile from public.user_profiles where lower(email) = v_email limit 1;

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
      crypt(p_password, gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
    );

    v_identity := jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true);
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid, v_identity, 'email', now(), now(), now());
  end if;

  perform public.claim_account_rows(v_uid, v_email);
  insert into public.auth_attempts (email, succeeded) values (v_email, true);

  return jsonb_build_object('ok', true, 'uid', v_uid);
end $$;
revoke all on function public.login_or_provision(text, text) from public;
grant execute on function public.login_or_provision(text, text) to anon, authenticated;

-- 8. Prix de référence et garde-fous métier --------------------------------
create table if not exists public.premium_prices (
  plan_id text primary key,
  label text not null,
  amount_fcfa integer not null check (amount_fcfa > 0),
  duration_days integer not null check (duration_days > 0),
  updated_at timestamptz not null default now()
);
insert into public.premium_prices (plan_id, label, amount_fcfa, duration_days) values
  ('semaine', '1 semaine', 1500, 7),
  ('mois', '1 mois', 6000, 30),
  ('an', '1 an', 72000, 365)
on conflict (plan_id) do update
  set amount_fcfa = excluded.amount_fcfa,
      duration_days = excluded.duration_days,
      label = excluded.label,
      updated_at = now();

alter table public.premium_prices enable row level security;
alter table public.premium_prices force row level security;
drop policy if exists premium_prices_read on public.premium_prices;
create policy premium_prices_read on public.premium_prices
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.premium_prices from anon, authenticated;

create or replace function public.guard_payment_order()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_expected integer;
begin
  if auth.uid() is not null and not public.is_owner() then
    new.owner_uid := auth.uid();
    new.status := 'en_attente';
    new.owner_note := null;
    new.reviewed_at := null;
  end if;

  if tg_op = 'INSERT' then
    select amount_fcfa into v_expected from public.premium_prices where plan_id = new.plan_id;
    if v_expected is null then
      raise exception 'Formule inconnue : %', new.plan_id;
    end if;
    if new.amount_fcfa is distinct from v_expected then
      raise exception 'Montant non conforme : attendu % FCFA pour la formule %', v_expected, new.plan_id;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists trg_guard_payment_order on public.payment_orders;
create trigger trg_guard_payment_order
  before insert or update on public.payment_orders
  for each row execute function public.guard_payment_order();

create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if public.is_owner() then return new; end if;

  if tg_op = 'INSERT' then
    new.role := 'user';
    new.plan := 'gratuit';
    new.owner_permissions := null;
    new.premium_until := null;
    new.premium_plan := null;
    new.premium_since := null;
    new.owner_uid := auth.uid();
    return new;
  end if;

  if new.role is distinct from old.role
     or new.plan is distinct from old.plan
     or new.premium_until is distinct from old.premium_until
     or new.premium_plan is distinct from old.premium_plan
     or new.premium_since is distinct from old.premium_since
     or new.owner_permissions is distinct from old.owner_permissions
     or new.owner_uid is distinct from old.owner_uid then
    raise exception 'Modification de privilèges refusée par la sécurité serveur';
  end if;

  return new;
end $$;

drop trigger if exists trg_guard_profile_privileges on public.user_profiles;
create trigger trg_guard_profile_privileges
  before insert or update on public.user_profiles
  for each row execute function public.guard_profile_privileges();

-- 9. Validation serveur des données de compte ------------------------------
alter table public.user_profiles drop constraint if exists user_profiles_email_format;
alter table public.user_profiles add constraint user_profiles_email_format
  check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$') not valid;
alter table public.user_profiles drop constraint if exists user_profiles_name_len;
alter table public.user_profiles add constraint user_profiles_name_len
  check (name is null or char_length(btrim(name)) between 2 and 80) not valid;
alter table public.user_profiles drop constraint if exists user_profiles_daily_minutes_range;
alter table public.user_profiles add constraint user_profiles_daily_minutes_range
  check (daily_minutes is null or daily_minutes between 1 and 1440) not valid;
alter table public.user_profiles drop constraint if exists user_profiles_target_score_range;
alter table public.user_profiles add constraint user_profiles_target_score_range
  check (target_score is null or target_score between 0 and 100) not valid;
