-- v80.9 — « Le Cloud ne marche pas » : la cause doit être lisible côté serveur.
--
-- Jusqu’ici, un échec Cloud côté client ne laissait **aucune trace** : ni la
-- base ni le serveur ne savaient ce que le navigateur avait vu. Le diagnostic
-- se faisait donc par hypothèses successives — exactement ce qui a coûté cinq
-- versions sur la connexion.
--
-- Cette migration crée un journal d’incidents techniques, alimenté par une
-- fonction `security definer` (la table elle-même n’est lisible ni par `anon`
-- ni par `authenticated`). Aucun secret n’est transmis : étape, code
-- d’erreur, version, agent, horodatage — rien de personnel, aucune donnée
-- pédagogique.

create table if not exists public.client_cloud_reports (
  id bigserial primary key,
  incident_id text not null,
  created_at timestamptz not null default now(),
  stage text not null,
  code text not null default '',
  detail jsonb,
  app_version text,
  user_agent text
);

comment on table public.client_cloud_reports is
  'v80.9 — Incidents Cloud remontés par le client (diagnostic technique uniquement : aucun secret, aucune donnée d’élève).';

alter table public.client_cloud_reports enable row level security;

-- Aucune lecture ni écriture directe : uniquement la fonction ci-dessous.
revoke all on public.client_cloud_reports from anon, authenticated;
grant usage, select on sequence public.client_cloud_reports_id_seq to anon, authenticated;

create or replace function public.report_cloud_incident(
  p_incident_id text,
  p_stage text,
  p_code text,
  p_detail jsonb,
  p_app_version text,
  p_user_agent text
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_stage text := left(coalesce(nullif(btrim(p_stage), ''), 'inconnu'), 40);
  v_recent int;
begin
  -- Anti-flood : au plus 30 rapports par étape et par tranche de 10 minutes.
  select count(*) into v_recent
    from public.client_cloud_reports
   where stage = v_stage
     and created_at > now() - interval '10 minutes';
  if v_recent >= 30 then
    return jsonb_build_object('ok', true, 'stored', false, 'reason', 'throttled');
  end if;

  insert into public.client_cloud_reports (incident_id, stage, code, detail, app_version, user_agent)
  values (
    left(coalesce(p_incident_id, 'inc-anonyme'), 80),
    v_stage,
    left(coalesce(p_code, ''), 400),
    p_detail,
    left(coalesce(p_app_version, ''), 20),
    left(coalesce(p_user_agent, ''), 180)
  );

  return jsonb_build_object('ok', true, 'stored', true);
end;
$function$;

comment on function public.report_cloud_incident(text, text, text, jsonb, text, text) is
  'v80.9 — Journalise un incident Cloud côté client (diagnostic seulement). Limité à 30 rapports / 10 minutes / étape.';

revoke all on function public.report_cloud_incident(text, text, text, jsonb, text, text) from public;
grant execute on function public.report_cloud_incident(text, text, text, jsonb, text, text) to anon, authenticated;
