/**
 * v80.6 — **« Tous les anciens comptes, même le compte propriétaire, doivent
 * revenir et être enregistrés dans le Cloud. »**
 *
 * Problème mesuré : l’écran « Comptes sauvegardés dans le Cloud » comptait
 * uniquement les profils présents **sur l’appareil**. Sur un téléphone neuf, il
 * affichait donc « 0 / 0 » alors que le Cloud contenait 11 fiches — dont celle
 * du propriétaire. Rien ne permettait de vérifier qu’un ancien compte était
 * réellement revenu.
 *
 * Ce module lit la vue `cloud_account_roster` (migration
 * `20261122190000_cloud_roster_v80_6.sql`) : identité, empreinte (booléen, jamais
 * le hash) et volume de données par compte. La vue est filtrée par les
 * politiques RLS existantes : un élève voit sa fiche, le Propriétaire voit tout.
 */
import { getSupabaseClient } from './supabaseSync';
import { reportCloudIncident } from './cloudReports';

/** Ligne telle que la vue la renvoie. */
export interface CloudRosterRow {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
  /** Vrai si une identité `auth.users` existe pour cette adresse. */
  hasIdentity: boolean;
  /** Vrai si une empreinte de mot de passe est enregistrée (jamais exposée). */
  hasPassword: boolean;
  /** Taille du `cloud_state_json` en caractères : 0 = compte vide. */
  stateSize: number;
}

export interface CloudRosterArchive {
  id: string;
  email: string;
  name: string;
  reason: string;
  capturedAt: string;
}

export interface CloudRosterSummary {
  /** Nombre de fiches visibles. */
  total: number;
  /** Fiches connectables : identité **et** mot de passe. */
  connectable: number;
  /** Fiches sans identité : conservées, mais pas encore connectables. */
  withoutIdentity: number;
  /** Fiches sans empreinte de mot de passe. */
  withoutPassword: number;
  /** Comptes qui contiennent des données (état non vide). */
  withData: number;
  /** Le compte propriétaire est-il présent ? */
  hasOwner: boolean;
  /** Total des archives (comptes impossibles à connecter, conservés). */
  archived: number;
}

/** Résumé pur : testable sans réseau. */
export function summarizeRoster(
  rows: CloudRosterRow[],
  archives: CloudRosterArchive[] = []
): CloudRosterSummary {
  return {
    total: rows.length,
    connectable: rows.filter((row) => row.hasIdentity && row.hasPassword).length,
    withoutIdentity: rows.filter((row) => !row.hasIdentity).length,
    withoutPassword: rows.filter((row) => !row.hasPassword).length,
    withData: rows.filter((row) => row.stateSize > 4).length,
    hasOwner: rows.some((row) => row.role === 'owner'),
    archived: archives.length,
  };
}

/** Phrase factuelle affichée dans l’application, ou `null` si le Cloud est vide. */
export function describeRoster(summary: CloudRosterSummary): string | null {
  if (summary.total === 0) return null;
  const parts = [`${summary.total} compte(s) enregistré(s) dans le Cloud`];
  parts.push(`${summary.connectable} avec identifiant et mot de passe`);
  if (summary.withoutIdentity > 0) {
    parts.push(`${summary.withoutIdentity} conservé(s) mais non connectable(s)`);
  }
  if (summary.archived > 0) parts.push(`${summary.archived} archivé(s)`);
  if (!summary.hasOwner) parts.push('compte propriétaire absent');
  return parts.join(' · ');
}

type RosterClient = ReturnType<typeof getSupabaseClient>;

function mapRow(raw: Record<string, unknown>): CloudRosterRow {
  return {
    id: String(raw.id ?? ''),
    email: String(raw.email ?? ''),
    name: String(raw.name ?? ''),
    role: String(raw.role ?? 'user'),
    createdAt: String(raw.created_at ?? ''),
    hasIdentity: raw.a_identite === true,
    hasPassword: raw.a_mot_de_passe === true,
    stateSize: Number(raw.taille_etat ?? 0) || 0,
  };
}

/**
 * Lit l’inventaire du Cloud. Ne lève jamais : un inventaire indisponible ne doit
 * pas empêcher de travailler — il renvoie simplement des listes vides.
 */
export async function fetchCloudRoster(client?: RosterClient): Promise<{
  rows: CloudRosterRow[];
  archives: CloudRosterArchive[];
  summary: CloudRosterSummary;
  error?: string;
}> {
  const empty = summarizeRoster([], []);
  const sb = client ?? getSupabaseClient();
  if (!sb) return { rows: [], archives: [], summary: empty, error: 'Cloud non configuré.' };

  try {
    const [{ data: profileRows, error: profileError }, { data: archiveRows }] = await Promise.all([
      sb
        .from('cloud_account_roster')
        .select('id,email,name,role,created_at,a_identite,a_mot_de_passe,taille_etat')
        .order('created_at', { ascending: true }),
      sb
        .from('account_archives')
        .select('id,email,name,reason,captured_at')
        .order('captured_at', { ascending: false })
        .limit(200),
    ]);

    const rows = Array.isArray(profileRows) ? profileRows.map(mapRow) : [];
    const archives: CloudRosterArchive[] = Array.isArray(archiveRows)
      ? archiveRows.map((raw) => ({
          id: String((raw as Record<string, unknown>).id ?? ''),
          email: String((raw as Record<string, unknown>).email ?? ''),
          name: String((raw as Record<string, unknown>).name ?? ''),
          reason: String((raw as Record<string, unknown>).reason ?? ''),
          capturedAt: String((raw as Record<string, unknown>).captured_at ?? ''),
        }))
      : [];

    if (profileError?.message) {
      // v80.9 — l'inventaire ne peut pas être lu : l'incident part au serveur avec
      // le message exact (souvent un refus RLS faute de session, ou un 429 du proxy).
      void reportCloudIncident({ stage: 'roster', code: profileError.message });
    }

    return {
      rows,
      archives,
      summary: summarizeRoster(rows, archives),
      error: profileError?.message,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur réseau Cloud.';
    void reportCloudIncident({ stage: 'roster', code: message });
    return { rows: [], archives: [], summary: empty, error: message };
  }
}
