-- v80.12 — « Enlève le truc de mot de passe pour accéder à la liste des comptes. »
--
-- La console v80.11 exigeait de ressaisir le mot de passe Propriétaire. C’est
-- inutile dès lors que le Propriétaire est **déjà** authentifié : la RPC
-- `owner_cloud_users()` s’appuie sur `is_owner()` (session courante) et lit les
-- fiches en `security definer` — une seule requête, sans mot de passe, sans
-- dépendre des aléas de la RLS ligne par ligne.
--
-- Les actions (rôle, plan) passent par `owner_update_user()`, vérifiée de la même
-- façon : un élève ne peut ni lire ni modifier les fiches des autres, et le
-- compte Fondateur reste protégé.
--
-- Cause mesurée de l’échec précédent (journal `client_cloud_reports`) :
-- `TypeError: Failed to fetch` — le chemin réseau du Cloud, pas la RLS. Le client
-- interroge désormais Supabase **en direct** et n’utilise le proxy qu’en secours.
--
-- L’entrée par mot de passe (`owner_console`) est supprimée : plus de champ de
-- mot de passe dans l’application, plus de point d’appel anonyme.

create or replace function public.owner_cloud_users()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_rows jsonb;
begin
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'session_required');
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
  select coalesce(auth.jwt() ->> 'email', 'proprietaire'), 'list', null, 'ok';

  return jsonb_build_object(
    'ok', true,
    'action', 'list',
    'rows', v_rows,
    'total', jsonb_array_length(v_rows),
    'termine_le', now()
  );
end;
$function$;

comment on function public.owner_cloud_users() is
  'v80.12 — Liste des comptes Cloud pour le Propriétaire authentifié (session), sans mot de passe à ressaisir. Aucune lecture possible pour un autre compte.';

revoke all on function public.owner_cloud_users() from public;
grant execute on function public.owner_cloud_users() to authenticated;

create or replace function public.owner_update_user(
  p_target_id text,
  p_role text default null,
  p_plan text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_target public.user_profiles;
  v_is_founder boolean;
  v_rows jsonb;
begin
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'session_required');
  end if;
  if p_target_id is null or btrim(p_target_id) = '' then
    return jsonb_build_object('ok', false, 'error', 'target_required');
  end if;
  if p_role is not null and btrim(p_role) not in ('user', 'teacher', 'admin', 'owner') then
    return jsonb_build_object('ok', false, 'error', 'invalid_role');
  end if;
  if p_plan is not null and btrim(p_plan) not in ('gratuit', 'premium') then
    return jsonb_build_object('ok', false, 'error', 'invalid_plan');
  end if;

  select * into v_target from public.user_profiles where id = p_target_id;
  if v_target.id is null then
    return jsonb_build_object('ok', false, 'error', 'target_not_found');
  end if;

  v_is_founder := lower(coalesce(v_target.email, '')) = 'toudjingarlionelngarleje@gmail.com'
               or v_target.role = 'owner';

  -- Le Fondateur garde son rôle : ni rétrogradé, ni dupliqué sur un autre compte.
  if v_is_founder and p_role is not null and btrim(p_role) <> 'owner' then
    insert into public.owner_console_events (email, action, target_id, outcome)
    select coalesce(auth.jwt() ->> 'email', 'proprietaire'), 'refus_owner_protege', p_target_id, 'refused';
    return jsonb_build_object('ok', false, 'error', 'owner_protected');
  end if;
  if not v_is_founder and p_role = 'owner' then
    return jsonb_build_object('ok', false, 'error', 'owner_protected');
  end if;

  update public.user_profiles
     set role = coalesce(btrim(p_role), role),
         plan = coalesce(btrim(p_plan), plan),
         premium_since = case
           when btrim(coalesce(p_plan, '')) = 'premium' then coalesce(premium_since, now())
           else premium_since
         end,
         updated_at = now()
   where id = p_target_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at nulls last, r.email), '[]'::jsonb)
    into v_rows
    from (
      select p.id, p.email, p.name, p.role, p.plan, p.streak_days, p.created_at, p.updated_at,
             (p.password_hash is not null) as a_mot_de_passe,
             exists (select 1 from auth.users u where lower(u.email) = lower(p.email)) as a_identite,
             coalesce(length(p.cloud_state_json::text), 0) as taille_etat
        from public.user_profiles p
    ) r;

  insert into public.owner_console_events (email, action, target_id, outcome)
  select coalesce(auth.jwt() ->> 'email', 'proprietaire'),
         case when p_role is not null then 'set_role' else 'set_plan' end,
         p_target_id,
         'ok';

  return jsonb_build_object(
    'ok', true,
    'action', case when p_role is not null then 'set_role' else 'set_plan' end,
    'rows', v_rows,
    'total', jsonb_array_length(v_rows),
    'termine_le', now()
  );
end;
$function$;

comment on function public.owner_update_user(text, text, text) is
  'v80.12 — Change le rôle ou le plan d’une fiche Cloud, réservé au Propriétaire authentifié. Compte Fondateur protégé.';

revoke all on function public.owner_update_user(text, text, text) from public;
grant execute on function public.owner_update_user(text, text, text) to authenticated;

-- Plus aucun point d’entrée par mot de passe : le champ disparaît de l’interface
-- et de la base.
drop function if exists public.owner_console(text, text, text, text, text, text);
