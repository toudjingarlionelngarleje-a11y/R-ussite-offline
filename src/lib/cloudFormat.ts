/**
 * v80.10 — **« Si le Cloud de l’application a un problème, formate le et
 * réinsère les anciens comptes déjà créés dessus. »**
 *
 * Deux décisions de conception, prises pour ne jamais perdre une donnée
 * d’élève :
 *
 * 1. « Formater » ne veut **pas** dire vider le Cloud. Cela veut dire remettre
 *    d’aplomb l’état *dérivé* : rattachements `owner_uid` manquants, empreintes
 *    de mot de passe absentes, états vides qu’une photo antérieure permet de
 *    restaurer, propriétaire unique, fiches/identités orphelines.
 * 2. **Aucune suppression n’est exécutée.** La fonction serveur
 *    `public.format_and_reinsert_cloud()` prend d’abord une photographie de
 *    chaque fiche (`account_backups`, raison `format-v80.10`), puis seulement
 *    réinsère. Les archives (`account_archives`) restent intactes.
 *
 * Ce module ne contient que des fonctions pures (testables sans réseau) ; le
 * module `cloudFormatRun.ts` fait l’appel réseau.
 */

/** Rapport renvoyé par `format_and_reinsert_cloud()` — jamais un `any`. */
export interface CloudFormatReport {
  ok: boolean;
  /** Code d’erreur serveur (`owner_only`, `timeout`, `network`…). */
  error: string | null;
  origin: string | null;
  profilesBefore: number;
  profilesAfter: number;
  identities: number;
  backupsWritten: number;
  profilesCreated: number;
  relinked: number;
  hashesFilled: number;
  statesRestored: number;
  profilesWithoutIdentity: number;
  identitiesWithoutProfile: number;
  archives: number;
  coverageProfilesCreated: number;
  coverageArchivesCreated: number;
  finishedAt: string | null;
}

function int(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Lecture tolérante du JSON renvoyé par la RPC : un champ absent vaut 0, jamais
 * `NaN` ni `undefined` affiché à l’écran. Testé sur des charges partielles.
 */
export function parseCloudFormatReport(raw: unknown): CloudFormatReport {
  const source: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ok = source.ok === true;
  const errorCode = str(source.error);
  return {
    ok,
    error: ok ? null : errorCode ?? 'unknown',
    origin: str(source.origine) ?? str(source.origin),
    profilesBefore: int(source.profils_avant),
    profilesAfter: int(source.profils_apres),
    identities: int(source.identites),
    backupsWritten: int(source.photos_ecrites),
    profilesCreated: int(source.fiches_creees),
    relinked: int(source.rattachements),
    hashesFilled: int(source.empreintes_reprises),
    statesRestored: int(source.etats_restaures),
    profilesWithoutIdentity: int(source.fiches_sans_identite),
    identitiesWithoutProfile: int(source.identites_sans_fiche),
    archives: int(source.archives),
    coverageProfilesCreated: int(source.couverture_profils_crees),
    coverageArchivesCreated: int(source.couverture_archives_creees),
    finishedAt: str(source.termine_le),
  };
}

/** Phrase lisible pour un code d’erreur serveur ou réseau. */
export function describeCloudFormatError(code?: string | null): string {
  switch ((code ?? '').trim()) {
    case 'owner_only':
      return 'Seul le compte Propriétaire peut formater le Cloud. Rien n’a été modifié.';
    case 'timeout':
      return 'Le serveur n’a pas répondu dans le délai imparti. Relance le formatage : il est rejouable sans risque.';
    case 'network':
      return 'Le Cloud est injoignable pour le moment. Vérifie la connexion puis relance : aucun compte n’a été perdu.';
    case 'not_installed':
      return 'La fonction de formatage n’est pas encore installée sur ce projet Cloud. La mise à jour du serveur est en cours.';
    case 'unknown':
      return 'Le serveur a répondu sans rapport exploitable. Rien n’a été supprimé ; relance le formatage.';
    default:
      return code ? `Le formatage a été refusé par le serveur (${code}). Rien n’a été supprimé.` : '';
  }
}

/**
 * Résumé factuel en français, à partir des seuls compteurs mesurés. Le texte ne
 * promet jamais plus que ce que le serveur a réellement écrit.
 */
export function describeCloudFormatReport(report: CloudFormatReport): string {
  if (!report.ok) return describeCloudFormatError(report.error);

  const parts: string[] = [
    `Cloud formaté : ${report.profilesAfter} compte${report.profilesAfter > 1 ? 's' : ''} en place (${report.profilesBefore} avant).`,
  ];
  parts.push(
    report.backupsWritten > 0
      ? `${report.backupsWritten} fiche${report.backupsWritten > 1 ? 's' : ''} photographiée${report.backupsWritten > 1 ? 's' : ''} avant toute modification.`
      : 'Aucune nouvelle photographie nécessaire : les photos récentes existaient déjà.'
  );
  if (report.profilesCreated > 0) parts.push(`${report.profilesCreated} compte(s) réinséré(s) depuis une identité sans fiche.`);
  if (report.relinked > 0) parts.push(`${report.relinked} fiche(s) rattachée(s) à leur identité.`);
  if (report.hashesFilled > 0) parts.push(`${report.hashesFilled} empreinte(s) de mot de passe reprise(s).`);
  if (report.statesRestored > 0) parts.push(`${report.statesRestored} état(s) vide(s) restauré(s) depuis une photo.`);
  if (
    report.profilesCreated === 0 &&
    report.relinked === 0 &&
    report.hashesFilled === 0 &&
    report.statesRestored === 0
  ) {
    parts.push('Rien ne manquait : le Cloud était déjà cohérent.');
  }
  parts.push(
    report.identitiesWithoutProfile === 0
      ? 'Aucune identité sans fiche.'
      : `${report.identitiesWithoutProfile} identité(s) restent sans fiche.`
  );
  if (report.profilesWithoutIdentity > 0) {
    parts.push(
      `${report.profilesWithoutIdentity} fiche(s) conservée(s) sans identifiant Cloud : elles restent lisibles et ne sont jamais supprimées.`
    );
  }
  parts.push(`${report.archives} archive(s) conservée(s).`);
  return parts.join(' ');
}

/** Vrai si le dernier formatage a laissé un défaut mesurable à signaler. */
export function cloudFormatNeedsAttention(report: CloudFormatReport): boolean {
  return !report.ok || report.identitiesWithoutProfile > 0;
}
