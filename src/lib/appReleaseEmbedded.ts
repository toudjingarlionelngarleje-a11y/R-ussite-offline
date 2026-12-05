/**
 * v66.0 — Version **embarquée** dans le build (celle que l’élève possède).
 *
 * Le fichier `app-release.json` de la racine est la source unique : il est
 * importé ici (donc **compilé dans le bundle**, impossible à falsifier ou à
 * périmer par un cache HTTP), puis **copié tel quel** à la racine du site au
 * build (`scripts/inject-sw-precache.mjs`). L’application compare donc :
 *
 *   • `EMBEDDED_RELEASE` — les données réellement présentes dans l’APK/PWA ;
 *   • le fichier **publié** `/app-release.json` — les données disponibles.
 *
 * C’est cette comparaison qui déclenche « Nouvelles données disponibles ».
 */
import rawRelease from '../../app-release.json';
import { AppRelease, parseAppRelease } from './appRelease';

/** Manifeste de la version livrée avec ce build (`null` seulement s’il est invalide). */
export const EMBEDDED_RELEASE: AppRelease | null = parseAppRelease(rawRelease);

/** Données brutes du manifeste (utilisées par les tests de cohérence). */
export const EMBEDDED_RELEASE_RAW: unknown = rawRelease;

export function embeddedReleaseId(): string {
  return EMBEDDED_RELEASE?.releaseId ?? 'inconnue';
}
