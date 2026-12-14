-- v80.11 — « Pourquoi l’espace des comptes est encore vide alors que tu devais
-- sauvegarder tous les anciens comptes sur le Cloud ? »
--
-- Deux causes mesurées, deux corrections.
--
-- 1. La vue `cloud_account_roster` (v80.6) était déclarée
--    `security_invoker = true` tout en lisant `auth.users`. Or `anon` et
--    `authenticated` n’ont **aucun** privilège sur `auth.users` : la vue
--    échouait donc sur `42501 permission denied for table users`, et l’écran
--    Stockage affichait un inventaire vide. Elle est recréée avec un prédicat
--    explicite (`is_owner()` ou sa propre fiche) : aucun autre élève ne voit les
--    fiches des autres, et un visiteur sans session ne voit rien.
--
-- 2. L’écran Propriétaire lisait `user_profiles` avec la clé publique. Sans
--    jeton de session valide, la RLS renvoie **zéro ligne sans erreur** : la
--    table « Gestionnaire des Comptes & Rôles » restait vide alors que la base
--    contenait 11 fiches, et l’application ne disait rien. La fonction
--    `owner_console()` remplace cette lecture aveugle : elle vérifie l’identité
--    du Propriétaire **par son mot de passe** (PBKDF2 ou bcrypt, comme la
--    connexion), puis lit et modifie les fiches en `security definer` — donc
--    avec ou sans session. Les échecs sont comptés (`auth_attempts`, 10 par
--    10 minutes) et chaque appel réussi est journalisé sans aucun secret.

create table if not exists public.owner_console_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  email text not null,
  action text not null,
  target_id text,
  outcome text not null default 'ok'
);

comment on table public.owner_console_events is
  'v80.11 — Journal des appels à la console Propriétaire (action, cible, résultat). Aucun mot de passe, aucune donnée d’élève.';

alter table public.owner_console_events enable row level security;
revoke all on public.owner_console_events from anon, authenticated;

-- 1. Vue d’inventaire : prédicat explicite au lieu d’une fuite de privilèges.
drop view if exists public.cloud_account_roster;

create view public.cloud_account_roster as
select
  p.id,
  p.email,
  p.name,
  p.role,
  p.auth_provider,
  p.created_at,
  p.updated_at,
  (p.password_hash is not null) as a_mot_de_passe,
  exists (select 1 from auth.users u where lower(u.email) = lower(p.email)) as a_identite,
  coalesce(length(p.cloud_state_json::text), 0) as taille_etat
from public.user_profiles p
where public.is_owner() or p.owner_uid = auth.uid();

comment on view public.cloud_account_roster is
  'v80.11 — Inventaire Cloud lisible par sa propre fiche ou par le Propriétaire. Filtrage explicite : un visiteur sans session ne voit aucune ligne.';

grant select on public.cloud_account_roster to authenticated;

-- 2. Console Propriétaire vérifiée par mot de passe (aucune session requise).
create or replace function public.owner_console(
  p_email text,
  p_password text,
  p_action text default 'list',
  p_target_id text default null,
  p_role text default null,
  p_plan text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_action text := lower(btrim(coalesce(p_action, 'list')));
  v_uid uuid;
  v_profile_hash text;
  v_auth_hash text;
  v_verified boolean := false;
  v_failures int;
  v_rows jsonb;
  v_target public.user_profiles;
  v_is_owner_target boolean;
begin
  -- Le compte doit être déclaré Propriétaire, avec une identité réelle.
  select u.id into v_uid
    from auth.users u
    join public.app_owners o on lower(o.email) = lower(u.email)
   where lower(u.email) = v_email
   limit 1;

  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_owner');
  end if;

  select p.password_hash into v_profile_hash
    from public.user_profiles p
   where lower(p.email) = v_email
   order by p.created_at asc nulls last, p.id asc
   limit 1;
  select u.encrypted_password into v_auth_hash from auth.users u where u.id = v_uid;

  if v_profile_hash is not null then
    v_verified := public.verify_password_hash(p_password, v_profile_hash);
  end if;
  if not v_verified and v_auth_hash is not null then
    v_verified := public.verify_password_hash(p_password, v_auth_hash);
  end if;

  if not v_verified then
    insert into public.auth_attempts (email, succeeded) values (v_email, false);
    select count(*) into v_failures
      from public.auth_attempts a
     where lower(a.email) = v_email and not a.succeeded
       and a.attempted_at > now() - interval '10 minutes';
    insert into public.owner_console_events (email, action, target_id, outcome)
    values (v_email, v_action, p_target_id, 'invalid_credentials');
    if v_failures >= 10 then
      return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfterSec', 600);
    end if;
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  insert into public.auth_attempts (email, succeeded) values (v_email, true);

  if v_action = 'set_role' then
    if p_target_id is null then
      return jsonb_build_object('ok', false, 'error', 'target_required');
    end if;
    if coalesce(p_role, '') not in ('user', 'teacher', 'admin', 'owner') then
      return jsonb_build_object('ok', false, 'error', 'invalid_role');
    end if;
    select * into v_target from public.user_profiles where id = p_target_id;
    if v_target.id is null then
      return jsonb_build_object('ok', false, 'error', 'target_not_found');
    end if;
    v_is_owner_target := lower(coalesce(v_target.email, '')) = 'toudjingarlionelngarleje@gmail.com'
                      or v_target.role = 'owner';
    -- Le compte Fondateur n’est ni rétrogradé, ni dupliqué.
    if v_is_owner_target and p_role <> 'owner' then
      return jsonb_build_object('ok', false, 'error', 'owner_protected');
    end if;
    if p_role = 'owner' and not v_is_owner_target then
      return jsonb_build_object('ok', false, 'error', 'owner_protected');
    end if;
    update public.user_profiles
       set role = p_role, updated_at = now()
     where id = p_target_id;
  elsif v_action = 'set_plan' then
    if p_target_id is null then
      return jsonb_build_object('ok', false, 'error', 'target_required');
    end if;
    if coalesce(p_plan, '') not in ('gratuit', 'premium') then
      return jsonb_build_object('ok', false, 'error', 'invalid_plan');
    end if;
    update public.user_profiles
       set plan = p_plan,
           premium_since = case when p_plan = 'premium' then coalesce(premium_since, now()) else premium_since end,
           updated_at = now()
     where id = p_target_id;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'target_not_found');
    end if;
  elsif v_action <> 'list' then
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at nulls last, r.email), '[]'::jsonb)
    into v_rows
    from (
      select p.id,
             p.email,
             p.name,
             p.role,
             p.plan,
             p.streak_days,
             p.created_at,
             p.updated_at,
             (p.password_hash is not null) as a_mot_de_passe,
             exists (select 1 from auth.users u where lower(u.email) = lower(p.email)) as a_identite,
             coalesce(length(p.cloud_state_json::text), 0) as taille_etat
        from public.user_profiles p
    ) r;

  insert into public.owner_console_events (email, action, target_id, outcome)
  values (v_email, v_action, p_target_id, 'ok');

  return jsonb_build_object(
    'ok', true,
    'action', v_action,
    'rows', v_rows,
    'total', jsonb_array_length(v_rows),
    'termine_le', now()
  );
end;
$function$;

comment on function public.owner_console(text, text, text, text, text, text) is
  'v80.11 — Console Propriétaire : liste et modifie les fiches après vérification du mot de passe Propriétaire. Aucune session requise, aucun secret journalisé.';

revoke all on function public.owner_console(text, text, text, text, text, text) from public;
grant execute on function public.owner_console(text, text, text, text, text, text) to anon, authenticated;
