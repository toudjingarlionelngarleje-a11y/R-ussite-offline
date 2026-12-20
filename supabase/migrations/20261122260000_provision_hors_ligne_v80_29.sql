-- v80.29 — « Même les comptes créés hors ligne doivent être sauvegardés sur Supabase. »
--
-- Défaut mesuré (v80.28) : l'écriture de la fiche est la seule étape qui exige
-- une session, à cause de la politique `user_profiles_own_insert`
-- (`with check (owner_uid = auth.uid())`). Or un compte créé hors connexion n'a
-- ni session ni identité. La v80.28 rejouait la chaîne complète tant que
-- l'application restait ouverte (mot de passe en mémoire vive), mais si le
-- téléphone était fermé entre-temps, le compte ne partait jamais.
--
-- Constat qui rend le problème soluble : le mot de passe n'est PAS nécessaire
-- pour écrire la fiche. L'application garde déjà sur le disque une empreinte
-- PBKDF2 (`pbkdf2$<itérations>$<sel>$<hash>`), que `public.verify_pbkdf2` sait
-- vérifier. Et la création de l'identité, elle, sait déjà se faire sans session :
-- `public.login_or_provision(text, text)` est `security definer` et accordée à
-- `anon` ; elle crée l'identité au premier mot de passe vérifié, puis
-- `claim_account_rows` rattache la fiche.
--
-- Cette migration ajoute donc la seule brique manquante : une écriture de fiche
-- **sans session**, strictement limitée à la création d'un compte qui n'existe
-- pas encore.
--
-- Garde-fous (aucun n'est décoratif) :
--   * INSERTION SEULE : refus si une fiche existe déjà pour cette adresse ;
--   * refus si une identité `auth.users` existe déjà pour cette adresse
--     (aucun compte existant ne peut donc être approché, ni détourné) ;
--   * rôle, plan et privilèges FORCÉS côté serveur (`user` / `gratuit` / null) :
--     une fiche créée ainsi ne peut pas s'auto-promouvoir ;
--   * `owner_uid` laissé NULL : la fiche est rattachée à la première connexion
--     par `claim_account_rows`, jamais par l'appelant ;
--   * empreinte PBKDF2 au bon format, charge utile bornée (32 Ko), adresse
--     validée par la même expression que la contrainte de la table ;
--   * limitation de débit dédiée (6 créations par heure et par adresse), dans
--     une table séparée pour ne pas fausser le compteur de connexions ;
--   * la fonction ne renvoie que `{ok, id, created}` — jamais un contenu de fiche.

create table if not exists public.offline_provision_attempts (
  id bigserial primary key,
  email text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists offline_provision_attempts_email
  on public.offline_provision_attempts (email, attempted_at desc);
alter table public.offline_provision_attempts enable row level security;
revoke all on public.offline_provision_attempts from anon, authenticated;

create or replace function public.provision_local_profile(
  p_email text,
  p_password_hash text,
  p_profile jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_hash text := btrim(coalesce(p_password_hash, ''));
  v_profile jsonb := coalesce(p_profile, '{}'::jsonb);
  v_id text;
  v_name text;
  v_recent int;
begin
  ---------------------------------------------------------------------------
  -- 1. Validation d'entrée
  ---------------------------------------------------------------------------
  if v_email = '' or length(v_email) > 160
     or v_email !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_email');
  end if;

  if v_hash = '' or v_hash not like 'pbkdf2$%' or length(v_hash) > 400 then
    return jsonb_build_object('ok', false, 'error', 'invalid_hash');
  end if;

  if pg_column_size(v_profile) > 32768 then
    return jsonb_build_object('ok', false, 'error', 'payload_too_large');
  end if;

  ---------------------------------------------------------------------------
  -- 2. Limitation de débit (6 créations par heure et par adresse)
  ---------------------------------------------------------------------------
  select count(*) into v_recent
    from public.offline_provision_attempts a
   where a.email = v_email and a.attempted_at > now() - interval '1 hour';
  if v_recent >= 6 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.offline_provision_attempts (email) values (v_email);
  delete from public.offline_provision_attempts where attempted_at < now() - interval '2 days';

  ---------------------------------------------------------------------------
  -- 3. Aucun compte existant n'est approché
  ---------------------------------------------------------------------------
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    return jsonb_build_object('ok', false, 'error', 'identity_exists');
  end if;
  if exists (select 1 from public.user_profiles p where lower(p.email) = v_email) then
    return jsonb_build_object('ok', false, 'error', 'profile_exists');
  end if;

  ---------------------------------------------------------------------------
  -- 4. Création de la fiche — privilèges forcés, propriétaire laissé NULL
  ---------------------------------------------------------------------------
  v_id := coalesce(nullif(btrim(coalesce(v_profile->>'id', '')), ''), 'profil-' || md5(v_email));
  v_id := left(v_id, 120);
  if exists (select 1 from public.user_profiles p where p.id = v_id) then
    v_id := left(v_id, 90) || '-' || left(md5(v_email), 8);
  end if;

  v_name := btrim(coalesce(nullif(v_profile->>'name', ''), ''));
  if char_length(v_name) < 2 then
    v_name := coalesce(nullif(split_part(v_email, '@', 1), ''), v_email);
  end if;
  v_name := left(v_name, 80);

  insert into public.user_profiles (
    id, email, name, role, plan, owner_uid, password_hash, auth_provider,
    onboarding_completed, cloud_connected, cloud_migrated_at,
    premium_until, premium_plan, premium_since, owner_permissions,
    streak_days, created_at, updated_at
  ) values (
    v_id, v_email, v_name, 'user', 'gratuit', null, v_hash, 'password',
    false, true, now(),
    null, null, null, null,
    greatest(1, coalesce(nullif((v_profile->>'streak_days')::int, 0), 1)), now(), now()
  );

  ---------------------------------------------------------------------------
  -- 5. Champs facultatifs — un type inattendu ne doit pas empêcher la fiche
  --    d'exister : chaque groupe est isolé dans son propre bloc.
  ---------------------------------------------------------------------------
  begin
    update public.user_profiles set
      category = coalesce(nullif(v_profile->>'category', ''), category),
      country = coalesce(nullif(v_profile->>'country', ''), country),
      study_level = coalesce(nullif(v_profile->>'study_level', ''), study_level),
      exam_id = coalesce(nullif(v_profile->>'exam_id', ''), exam_id),
      current_level = coalesce(nullif(v_profile->>'current_level', ''), current_level),
      daily_minutes = greatest(1, least(1440, coalesce((v_profile->>'daily_minutes')::int, 45))),
      target_score = greatest(0, least(100, coalesce((v_profile->>'target_score')::int, 70))),
      updated_at = now()
    where id = v_id;
  exception when others then
    null;
  end;

  begin
    if jsonb_typeof(v_profile->'selected_subject_ids') = 'array' then
      update public.user_profiles
         set selected_subject_ids = array(
               select jsonb_array_elements_text(v_profile->'selected_subject_ids')
             )::text[]
       where id = v_id;
    end if;
  exception when others then
    null;
  end;

  begin
    if jsonb_typeof(v_profile->'rest_days') = 'array' then
      update public.user_profiles
         set rest_days = array(
               select jsonb_array_elements_text(v_profile->'rest_days')
             )::int[]
       where id = v_id;
    end if;
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true, 'id', v_id, 'created', true);
end;
$function$;

revoke all on function public.provision_local_profile(text, text, jsonb) from public;
grant execute on function public.provision_local_profile(text, text, jsonb) to anon, authenticated;

comment on function public.provision_local_profile(text, text, jsonb) is
  'v80.29 — création d''une fiche pour un compte créé hors ligne (insertion seule, privilèges forcés, propriétaire NULL).';
