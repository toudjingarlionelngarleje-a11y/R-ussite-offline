/**
 * v69.0 — nom et logo officiels de l’application.
 *
 * Le nom s’affiche dans l’interface, le manifeste PWA et le libellé Android ;
 * le logo est une image unique (`public/logo-nova.png`, fond transparent)
 * déclinée en toutes les tailles par `scripts/apply-logo.py`.
 */
export const APP_NAME = 'Nova Éducation';

/** Chemin du logo, compatible site (`/`) et APK (bundle embarqué, base `./`). */
export const BRAND_LOGO = `${(import.meta.env as { BASE_URL?: string }).BASE_URL ?? '/'}logo-nova.png`;
