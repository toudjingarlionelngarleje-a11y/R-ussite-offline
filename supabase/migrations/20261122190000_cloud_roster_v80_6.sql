-- v80.6 — « Tous les anciens comptes, même le compte propriétaire, doivent
-- revenir et être enregistrés dans le Cloud ».
--
-- Mesure du 13 décembre 2026 :
--   • 11 fiches, 9 identités, 2 archives ;
--   • 2 fiches sans mot de passe (`elianaminguelom@gmail.com`,
--     `ronelylanayal6@gmail.com`) : elles se connectaient par GoTrue mais
--     n’avaient aucun identifiant enregistré côté fiche ;
--   • aucune vue ne permettait au propriétaire de **voir** que tous les comptes
--     sont bien là — l’écran « Comptes sauvegardés dans le Cloud » ne comptait
--     que les profils présents sur l’appareil.
--
-- Cette migration expose une vue de lecture, filtrée par les politiques RLS
-- existantes (`security_invoker`) : chaque élève voit sa fiche, le Propriétaire
-- voit toutes les fiches (politique `user_profiles_own_select` → `is_owner()`).
-- Aucun hash de mot de passe n’est exposé : seulement un booléen.

create or replace view public.cloud_account_roster
with (security_invoker = true) as
select
  p.id,
  p.email,
  p.name,
  p.role,
  p.auth_provider,
  p.created_at,
  p.updated_at,
  (p.password_hash is not null) as a_mot_de_passe,
  exists (
    select 1 from auth.users u where lower(u.email) = lower(p.email)
  ) as a_identite,
  coalesce(length(p.cloud_state_json::text), 0) as taille_etat
from public.user_profiles p;

comment on view public.cloud_account_roster is
  'v80.6 — Inventaire des comptes du Cloud : identité, mot de passe et volume de données, sans aucun secret. Filtré par RLS.';

revoke all on public.cloud_account_roster from anon;
grant select on public.cloud_account_roster to authenticated;

-- Les deux fiches créées sans mot de passe (identité GoTrue seule) reçoivent une
-- empreinte vérifiable : on reprend l’empreinte **bcrypt** de GoTrue. Elle n’est
-- jamais affichée ; elle permet à `login_or_provision` de vérifier le mot de
-- passe même quand la fiche n’en avait pas.
update public.user_profiles p
   set password_hash = u.encrypted_password,
       updated_at = now()
  from auth.users u
 where lower(u.email) = lower(p.email)
   and p.password_hash is null
   and u.encrypted_password is not null;

-- Vérification d’empreinte tolérante : PBKDF2 (format historique de
-- l’application) **ou** bcrypt (format de GoTrue). Sans cela, une fiche dont
-- l’empreinte vient de GoTrue ne pourrait pas se connecter par le chemin serveur.
create or replace function public.verify_password_hash(p_password text, p_hash text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
begin
  if p_password is null or p_hash is null or length(p_hash) < 10 then
    return false;
  end if;
  if p_hash like 'pbkdf2$%' then
    return public.verify_pbkdf2(p_password, p_hash);
  end if;
  if p_hash like '$2a$%' or p_hash like '$2b$%' or p_hash like '$2y$%' then
    return crypt(p_password, p_hash) = p_hash;
  end if;
  return false;
end;
$function$;

comment on function public.verify_password_hash(text, text) is
  'v80.6 — Vérifie une empreinte PBKDF2 (application) ou bcrypt (GoTrue).';

grant execute on function public.verify_password_hash(text, text) to authenticated;
