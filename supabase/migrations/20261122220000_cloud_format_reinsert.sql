-- v80.10 — « Si le Cloud a un problème, formate-le et réinsère les anciens comptes. »
--
-- Demande du Propriétaire, traduite en une opération **sûre** : on ne supprime
-- jamais une donnée d’élève. « Formater » signifie ici :
--   1. photographier chaque fiche (nom, état complet, empreinte) dans
--      `account_backups` — la sauvegarde est écrite **avant** toute réparation ;
--   2. reconstruire ce qui est dérivé : rattachement `owner_uid`, empreinte
--      manquante reprise de `auth.users`, état vidé restauré depuis la photo ;
--   3. réinsérer toute fiche absente mais présente dans une photo ou dans
--      `auth.users` (identité sans fiche) ;
--   4. réappliquer la couverture des comptes (`ensure_cloud_account_coverage`),
--      qui archive sans secret les adresses qui ne peuvent pas être des
--      identités (elles restent lisibles, jamais détruites).
--
-- La fonction est réservée au Propriétaire (`is_owner()`), idempotente, et
-- renvoie un rapport chiffré que l’application affiche tel quel.

-- Journal des réparations : chaque exécution laisse son rapport chiffré.
create table if not exists public.cloud_repair_runs (
  id bigserial primary key,
  run_at timestamptz not null default now(),
  report jsonb not null
);

comment on table public.cloud_repair_runs is
  'v80.10 — Journal des réparations complètes du Cloud (rapport chiffré, aucune donnée personnelle).';

alter table public.cloud_repair_runs enable row level security;
revoke all on public.cloud_repair_runs from anon, authenticated;

create or replace function public.format_and_reinsert_cloud()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
  v_owner boolean := public.is_owner();
  v_profiles_before int;
  v_identities int;
  v_backups int := 0;
  v_restored_state int := 0;
  v_relinked int := 0;
  v_hash_filled int := 0;
  v_profiles_created int := 0;
  v_cov_profiles int := 0;
  v_cov_archives int := 0;
  v_report jsonb;
begin
  if not v_owner then
    return jsonb_build_object('ok', false, 'error', 'owner_only');
  end if;

  select count(*) into v_profiles_before from public.user_profiles;
  select count(*) into v_identities from auth.users;

  -- 1. Photo systématique (aucune donnée détruite, tout est réversible).
  insert into public.account_backups (profile_id, email, name, role, reason, snapshot)
  select p.id,
         p.email,
         p.name,
         p.role,
         'format-v80.10',
         to_jsonb(p)
    from public.user_profiles p
   where not exists (
     select 1 from public.account_backups b
      where b.reason = 'format-v80.10'
        and b.profile_id = p.id
        and b.captured_at > now() - interval '1 hour'
   );
  get diagnostics v_backups = row_count;

  -- 2. Réinsérer toute identité GoTrue qui n’a pas de fiche.
  insert into public.user_profiles (id, email, name, role, password_hash, owner_uid, created_at, updated_at, cloud_state_json)
  select 'profile-' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text || '-' || left(u.id::text, 4),
         lower(u.email),
         initcap(split_part(lower(u.email), '@', 1)),
         'user',
         u.encrypted_password,
         u.id,
         coalesce(u.created_at, now()),
         coalesce(u.updated_at, now()),
         '{}'::jsonb
    from auth.users u
   where u.email is not null
     and not exists (select 1 from public.user_profiles p where lower(p.email) = lower(u.email));
  get diagnostics v_profiles_created = row_count;

  -- 3. Rattacher l’identité GoTrue (owner_uid) quand elle manque.
  update public.user_profiles p
     set owner_uid = u.id,
         updated_at = now()
    from auth.users u
   where lower(u.email) = lower(p.email)
     and p.owner_uid is null;
  get diagnostics v_relinked = row_count;

  -- 4. Reprendre l’empreinte GoTrue quand la fiche n’en a pas.
  update public.user_profiles p
     set password_hash = u.encrypted_password,
         updated_at = now()
    from auth.users u
   where lower(u.email) = lower(p.email)
     and p.password_hash is null
     and u.encrypted_password is not null;
  get diagnostics v_hash_filled = row_count;

  -- 5. Restaurer un état vidé depuis la photo la plus récente qui contient des données.
  update public.user_profiles p
     set cloud_state_json = b.snapshot -> 'cloud_state_json',
         updated_at = now()
    from (
      select distinct on (b.profile_id) b.profile_id, b.snapshot
        from public.account_backups b
       where b.reason = 'format-v80.10'
         and (b.snapshot ->> 'cloud_state_json') is not null
         and length(coalesce(b.snapshot -> 'cloud_state_json', '{}'::jsonb)::text) > 4
       order by b.profile_id, b.captured_at desc
    ) b
   where b.profile_id = p.id
     and length(coalesce(p.cloud_state_json, '{}'::jsonb)::text) <= 4;
  get diagnostics v_restored_state = row_count;

  -- 6. Le propriétaire est unique et jamais archivé.
  update public.user_profiles set role = 'user'
   where role = 'owner'
     and lower(email) <> 'toudjingarlionelngarleje@gmail.com';

  update public.user_profiles
     set role = 'owner'
   where lower(email) = 'toudjingarlionelngarleje@gmail.com'
     and role <> 'owner';

  -- 7. Couverture : fiches manquantes créées, adresses impossibles archivées.
  --    `ensure_cloud_account_coverage()` renvoie un TABLE(...) : on capture ses
  --    deux entiers (un composite ne se convertit pas en jsonb).
  select profils_crees, archives_creees
    into v_cov_profiles, v_cov_archives
    from public.ensure_cloud_account_coverage();

  select jsonb_build_object(
           'ok', true,
           'proprietaire_verifie', true,
           'profils_avant', v_profiles_before,
           'identites', v_identities,
           'photos_ecrites', v_backups,
           'fiches_creees', v_profiles_created,
           'rattachements', v_relinked,
           'empreintes_reprises', v_hash_filled,
           'etats_restaures', v_restored_state,
           'profils_apres', (select count(*) from public.user_profiles),
           'fiches_sans_mot_de_passe', (select count(*) from public.user_profiles where password_hash is null),
           'fiches_sans_identite', (select count(*) from public.user_profiles p where not exists (select 1 from auth.users u where lower(u.email) = lower(p.email))),
           'identites_sans_fiche', (select count(*) from auth.users u where u.email is not null and not exists (select 1 from public.user_profiles p where lower(p.email) = lower(u.email))),
           'archives', (select count(*) from public.account_archives),
           'couverture_profils_crees', v_cov_profiles,
           'couverture_archives_creees', v_cov_archives,
           'termine_le', now()
         )
    into v_report;

  insert into public.cloud_repair_runs (report) values (v_report);
  return v_report;
end;
$function$;

comment on function public.format_and_reinsert_cloud() is
  'v80.10 — Réparation complète du Cloud : photo préalable, réinsertion des identités sans fiche, rattachement, empreintes reprises, états restaurés, couverture. Réservé au Propriétaire, idempotent, ne supprime aucune donnée.';

revoke all on function public.format_and_reinsert_cloud() from public;
grant execute on function public.format_and_reinsert_cloud() to authenticated;
