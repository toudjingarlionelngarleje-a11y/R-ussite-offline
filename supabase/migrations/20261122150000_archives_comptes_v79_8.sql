-- v79.8 — Archivage Cloud des comptes que la réinsertion écarte.
--
-- Contexte : la réinsertion (v77.0) ramène au Cloud tout compte qui peut ouvrir
-- une session. Les autres — compte créé sur l’appareil
-- (`@hors-ligne.reussite.local`), adresse incomplète, fiche sans mot de passe —
-- ne doivent pas réapparaître dans la liste de connexion, mais leur dossier ne
-- doit pas disparaître avec le téléphone.
--
-- Cette migration crée leur rangement (`account_archives`, propriétaire
-- uniquement, sans aucun secret) et une fonction de sauvegarde complète des
-- comptes déjà présents (`backup_all_accounts`).

create table if not exists public.account_archives (
  id text primary key,
  email text,
  name text,
  reason text not null,
  source_label text,
  owner_uid uuid,
  payload jsonb,
  fingerprint text,
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.account_archives enable row level security;

create index if not exists account_archives_email_idx
  on public.account_archives (lower(email));
create index if not exists account_archives_owner_idx
  on public.account_archives (owner_uid, captured_at desc);

-- Un compte hors connexion n’intéresse que son propriétaire : aucune lecture
-- anonyme, aucune lecture par un autre compte.
drop policy if exists account_archives_owner_select on public.account_archives;
drop policy if exists account_archives_owner_insert on public.account_archives;
drop policy if exists account_archives_owner_update on public.account_archives;

create policy account_archives_owner_select
  on public.account_archives for select to authenticated
  using (is_owner() or owner_uid = auth.uid());

create policy account_archives_owner_insert
  on public.account_archives for insert to authenticated
  with check (is_owner() or owner_uid = auth.uid());

create policy account_archives_owner_update
  on public.account_archives for update to authenticated
  using (is_owner() or owner_uid = auth.uid())
  with check (is_owner() or owner_uid = auth.uid());

-- Sauvegarde complète : un instantané pour chaque compte dont le dernier date
-- de plus de 24 h. Reprend la forme produite par le déclencheur
-- `archive_user_profile()` (profil sans hash de mot de passe + état Cloud),
-- et plafonne à 30 instantanés par adresse.
create or replace function public.backup_all_accounts(p_reason text default 'sauvegarde-complete')
returns table (email text, sauvegardes bigint)
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare
  r record;
begin
  for r in
    select p.* from public.user_profiles p
     where not exists (
       select 1 from public.account_backups b
        where lower(b.email) = lower(p.email)
          and b.captured_at > now() - interval '24 hours')
  loop
    insert into public.account_backups (profile_id, email, name, role, reason, snapshot)
    values (
      r.id,
      lower(r.email),
      r.name,
      r.role,
      lower(p_reason),
      jsonb_build_object(
        'profile', to_jsonb(r) - 'password_hash',
        'cloud_state_json', r.cloud_state_json,
        'captured_at', now()
      )
    );
  end loop;

  delete from public.account_backups b
   where b.email is not null
     and b.id not in (
       select b2.id from public.account_backups b2
        where b2.email = b.email
        order by b2.captured_at desc, b2.id desc
        limit 30
     );

  return query
    select lower(p.email) as email,
           (select count(*) from public.account_backups b where lower(b.email) = lower(p.email)) as sauvegardes
      from public.user_profiles p
     order by 1;
end;
$fn$;

-- Réservée au serveur : ni `anon` ni `authenticated` ne peuvent la déclencher.
revoke execute on function public.backup_all_accounts(text) from public;
revoke execute on function public.backup_all_accounts(text) from anon;
revoke execute on function public.backup_all_accounts(text) from authenticated;
