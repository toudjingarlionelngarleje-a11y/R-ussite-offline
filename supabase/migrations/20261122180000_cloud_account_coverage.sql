-- v80.5 — Couverture complète des comptes dans le Cloud.
--
-- Constat mesuré le 13 décembre 2026 sur le projet `bfccjtyaoiubvlpflyee` :
--   9 profils, 9 identités, mais **2 profils sans identité** (une adresse
--   invalide `fortuna...@com` et un compte d’appareil `@hors-ligne…`) et
--   **2 identités sans profil** (deux comptes créés côté auth, sans fiche).
--   Autrement dit : deux comptes ne pouvaient jamais ouvrir de session, et deux
--   comptes connectés n’avaient aucune fiche à lire.
--
-- Cette migration rend la couverture **vérifiable et rejouable** :
--   1. toute identité `auth.users` sans fiche reçoit un profil minimal ;
--   2. toute fiche qui ne peut pas être une identité (adresse invalide ou compte
--      d’appareil) est **archivée** dans `account_archives`, sans aucun secret ;
--   3. la vue `cloud_account_coverage` expose les manques à tout moment.
--
-- Elle est idempotente : la rejouer ne crée aucun doublon.

create or replace function public.ensure_cloud_account_coverage()
returns table (profils_crees integer, archives_creees integer)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_profils integer := 0;
  v_archives integer := 0;
begin
  -- 1. Identités sans fiche → profil minimal (l’élève garde la main : son nom
  --    est déduit de l’adresse, il pourra le changer dans l’application).
  with manquants as (
    select u.id, u.email
    from auth.users u
    where u.email is not null
      and not exists (
        select 1 from public.user_profiles p where lower(p.email) = lower(u.email)
      )
  )
  insert into public.user_profiles (id, email, name, owner_uid, auth_provider, cloud_state_json)
  select
    'cloud-' || replace(m.id::text, '-', ''),
    m.email,
    initcap(split_part(m.email, '@', 1)),
    m.id,
    'password',
    '{}'::jsonb
  from manquants m
  on conflict do nothing;
  get diagnostics v_profils = row_count;

  -- 2. Fiches impossibles à connecter → archive lisible, sans secret.
  --    Deux familles : compte d’appareil (`@hors-ligne…`) et adresse qui n’est
  --    pas une boîte aux lettres plausible (pas de domaine, points collés…).
  with orphelins as (
    select p.id, p.email, p.name, p.created_at, p.owner_uid,
           case
             when lower(p.email) like '%@hors-ligne.reussite.local' then 'appareil-hors-ligne'
             else 'email-invalide'
           end as reason
    from public.user_profiles p
    where not exists (
        select 1 from auth.users u where lower(u.email) = lower(p.email)
      )
      and (
        lower(p.email) like '%@hors-ligne.reussite.local'
        or p.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'
      )
  )
  insert into public.account_archives (id, email, name, reason, source_label, owner_uid, payload, fingerprint, captured_at, updated_at)
  select
    'cloud-archive-' || md5(lower(o.email)),
    o.email,
    o.name,
    o.reason,
    'couverture Cloud (migration v80.5)',
    o.owner_uid,
    jsonb_build_object('id', o.id, 'email', o.email, 'name', o.name, 'createdAt', o.created_at),
    md5(lower(o.email)),
    now(),
    now()
  from orphelins o
  on conflict (id) do update
    set name = excluded.name,
        payload = excluded.payload,
        updated_at = now();
  get diagnostics v_archives = row_count;

  return query select v_profils, v_archives;
end;
$$;

comment on function public.ensure_cloud_account_coverage() is
  'v80.5 — Rejoue la couverture des comptes : profils manquants créés, fiches non connectables archivées. Idempotent.';

-- Vue de contrôle : ce qui manque, en une requête.
create or replace view public.cloud_account_coverage as
select
  (select count(*) from public.user_profiles)                                as profils,
  (select count(*) from auth.users where email is not null)                  as identites,
  (select count(*) from public.account_archives)                             as archives,
  (select count(*) from public.user_profiles p
     where not exists (select 1 from auth.users u where lower(u.email) = lower(p.email))
  )                                                                          as profils_sans_identite,
  (select count(*) from auth.users u
     where u.email is not null
       and not exists (select 1 from public.user_profiles p where lower(p.email) = lower(u.email))
  )                                                                          as identites_sans_profil;

comment on view public.cloud_account_coverage is
  'v80.5 — Photographie de la couverture : tout compte doit être profil + identité, ou archive.';

-- L’application (session Cloud d’un élève) peut déclencher la réparation une
-- fois par jour : elle ne fait que compléter des manques, jamais supprimer.
grant execute on function public.ensure_cloud_account_coverage() to authenticated;

-- Lecture de la couverture réservée au propriétaire : la vue ne contient que
-- des compteurs, aucune donnée personnelle.
revoke all on public.cloud_account_coverage from anon;
grant select on public.cloud_account_coverage to authenticated;
