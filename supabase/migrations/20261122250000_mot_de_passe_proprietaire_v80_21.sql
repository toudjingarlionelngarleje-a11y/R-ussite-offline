-- ============================================================================
-- Nova Éducation — v80.21 : mot de passe Cloud du compte propriétaire
-- ============================================================================
-- Demande : « Ajoutes une option permettant de modifier le mot de passe du
-- Cloud en cas d'oubli pour le compte propriétaire. »
--
-- Deux situations, deux chemins, un seul propriétaire :
--
--   1. **Session ouverte** (l’application est déjà connectée au Cloud sur ce
--      téléphone) : le propriétaire choisit un nouveau mot de passe sans
--      connaître l’ancien. `owner_set_cloud_password` réécrit à la fois
--      l’empreinte bcrypt de GoTrue (`auth.users.encrypted_password`) et
--      l’empreinte PBKDF2 de `user_profiles.password_hash` — les deux chemins
--      de connexion restent donc d’accord.
--
--   2. **Oubli total, aucune session** (nouveau téléphone, session expirée) :
--      aucune messagerie n’est garantie sur ce déploiement. Le propriétaire
--      crée à l’avance une **clé de secours** (24 caractères, ~120 bits,
--      affichée une seule fois) ; `owner_recover_password` l’échange contre un
--      nouveau mot de passe. La clé n’est jamais stockée en clair : seule son
--      empreinte PBKDF2 salée est conservée, et elle est **consommée** au
--      premier usage réussi (une clé volée ne resservira pas).
--
-- Ce que le serveur refuse, par construction :
--   • toute autre adresse que celles de `public.app_owners` (`clé_invalide`,
--     sans révéler si le compte existe) ;
--   • plus de 5 essais de clé en 15 minutes (`trop_d_essais`) ;
--   • un mot de passe de moins de 8 caractères (`mot_de_passe_court`) ;
--   • une empreinte de clé mal formée ;
--   • tout appel sans session aux fonctions de changement direct
--     (`owner_set_cloud_password`, `owner_set_recovery_key`) : leurs droits
--     sont retirés à PUBLIC puis rendus au seul rôle `authenticated`, sinon
--     PostgreSQL laisse `anon` hériter du droit par défaut.
--
-- La 2FA du propriétaire n’est pas contournée : après récupération, la
-- connexion demande toujours le code 2FA, comme avant.
-- ============================================================================

-- 0. Table des clés de secours (une par propriétaire) -----------------------
create table if not exists public.owner_password_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  failures integer not null default 0,
  last_failure_at timestamptz
);

comment on table public.owner_password_recovery is
  'v80.21 — empreintes PBKDF2 des clés de secours du compte propriétaire. Jamais lisible par le client.';

alter table public.owner_password_recovery enable row level security;
alter table public.owner_password_recovery force row level security;
revoke all on public.owner_password_recovery from anon, authenticated;

-- 1. État : la session est-elle propriétaire, une clé existe-t-elle ? ------
create or replace function public.owner_password_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'non_connecte');
  end if;
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'pas_proprietaire');
  end if;
  return jsonb_build_object(
    'ok', true,
    'email', lower(coalesce(auth.email(), '')),
    'recovery_configured',
      exists (
        select 1 from public.owner_password_recovery
        where user_id = v_uid and used_at is null
      ),
    'recovery_created_at',
      (select created_at from public.owner_password_recovery where user_id = v_uid)
  );
end $$;
revoke all on function public.owner_password_state() from public;
grant execute on function public.owner_password_state() to authenticated;

-- 2. Changement direct : session propriétaire obligatoire -------------------
create or replace function public.owner_set_cloud_password(p_new_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_salt bytea := gen_random_bytes(16);
  v_hash text;
  v_users int := 0;
  v_profiles int := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'non_connecte');
  end if;
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'pas_proprietaire');
  end if;
  if p_new_password is null or length(p_new_password) < 8 then
    return jsonb_build_object('ok', false, 'error', 'mot_de_passe_court');
  end if;

  v_hash := 'pbkdf2$120000$' || encode(v_salt, 'hex') || '$'
            || encode(public.pbkdf2_sha256(p_new_password, v_salt, 120000), 'hex');

  -- Les deux chemins de connexion : GoTrue (bcrypt) et la base (PBKDF2).
  update auth.users
     set encrypted_password = crypt(p_new_password, gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = v_uid;
  get diagnostics v_users = row_count;

  update public.user_profiles
     set password_hash = v_hash, updated_at = now()
   where owner_uid = v_uid or lower(email) = v_email;
  get diagnostics v_profiles = row_count;

  return jsonb_build_object(
    'ok', v_users = 1,
    'compte', v_users,
    'profil', v_profiles
  );
end $$;
revoke all on function public.owner_set_cloud_password(text) from public;
grant execute on function public.owner_set_cloud_password(text) to authenticated;

-- 3. Créer ou remplacer la clé de secours (empreinte reçue, jamais la clé) --
create or replace function public.owner_set_recovery_key(p_key_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'non_connecte');
  end if;
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'pas_proprietaire');
  end if;
  if p_key_hash is null
     or p_key_hash !~ '^pbkdf2\$[0-9]{4,7}\$[0-9a-f]{16,64}\$[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'empreinte_invalide');
  end if;

  insert into public.owner_password_recovery (user_id, key_hash, created_at, used_at, failures, last_failure_at)
  values (v_uid, p_key_hash, now(), null, 0, null)
  on conflict (user_id) do update
    set key_hash = excluded.key_hash,
        created_at = now(),
        used_at = null,
        failures = 0,
        last_failure_at = null;

  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.owner_set_recovery_key(text) from public;
grant execute on function public.owner_set_recovery_key(text) to authenticated;

-- 4. Supprimer la clé de secours -------------------------------------------
create or replace function public.owner_clear_recovery_key()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'non_connecte');
  end if;
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'pas_proprietaire');
  end if;
  delete from public.owner_password_recovery where user_id = v_uid;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.owner_clear_recovery_key() from public;
grant execute on function public.owner_clear_recovery_key() to authenticated;

-- 5. Récupération sans session : clé de secours → nouveau mot de passe -----
--    Seule fonction joignable sans session. Elle ne dit jamais si l’adresse
--    existe : toute erreur d’identité renvoie `cle_invalide`.
create or replace function public.owner_recover_password(
  p_email text,
  p_key_hash text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
  v_row public.owner_password_recovery%rowtype;
  v_found boolean := false;
  v_salt bytea := gen_random_bytes(16);
  v_hash text;
  v_users int := 0;
  v_profiles int := 0;
begin
  if v_email = '' or p_key_hash is null or length(p_key_hash) < 20 then
    return jsonb_build_object('ok', false, 'error', 'demande_invalide');
  end if;
  -- Validation de forme identique à celle de la page de connexion.
  if p_new_password is null or length(p_new_password) < 8 then
    return jsonb_build_object('ok', false, 'error', 'mot_de_passe_court');
  end if;

  select u.id into v_uid
    from auth.users u
    join public.app_owners o on lower(o.email) = lower(u.email)
   where lower(u.email) = v_email
   limit 1;

  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'cle_invalide');
  end if;

  select * into v_row
    from public.owner_password_recovery
   where user_id = v_uid
   for update;
  v_found := found;

  if not v_found or v_row.used_at is not null then
    return jsonb_build_object('ok', false, 'error', 'cle_invalide');
  end if;

  -- Verrouillage : 5 essais ratés en 15 minutes bloquent la clé.
  if v_row.failures >= 5
     and v_row.last_failure_at is not null
     and v_row.last_failure_at > now() - interval '15 minutes' then
    return jsonb_build_object('ok', false, 'error', 'trop_d_essais');
  end if;

  if v_row.key_hash <> p_key_hash then
    update public.owner_password_recovery
       set failures = failures + 1, last_failure_at = now()
     where user_id = v_uid;
    return jsonb_build_object('ok', false, 'error', 'cle_invalide');
  end if;

  v_hash := 'pbkdf2$120000$' || encode(v_salt, 'hex') || '$'
            || encode(public.pbkdf2_sha256(p_new_password, v_salt, 120000), 'hex');

  update auth.users
     set encrypted_password = crypt(p_new_password, gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = v_uid;
  get diagnostics v_users = row_count;

  update public.user_profiles
     set password_hash = v_hash, updated_at = now()
   where owner_uid = v_uid or lower(email) = v_email;
  get diagnostics v_profiles = row_count;

  -- Clé à usage unique : consommée dès qu’elle a servi.
  delete from public.owner_password_recovery where user_id = v_uid;

  return jsonb_build_object(
    'ok', v_users = 1,
    'compte', v_users,
    'profil', v_profiles,
    'cle_consommee', true
  );
end $$;
revoke all on function public.owner_recover_password(text, text, text) from public;
grant execute on function public.owner_recover_password(text, text, text) to anon, authenticated;
