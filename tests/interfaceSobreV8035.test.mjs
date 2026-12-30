/**
 * v80.35 — Bilan d'interface : « trop d'éléments à l'écran ».
 *
 * Quatre reproches précis, tous vérifiables dans le code :
 *
 *   1. « Réduire les bannières d'installation et de mise à jour » ;
 *   2. « Demander l'autorisation des rappels après la première session, sans
 *      citer Duolingo » ;
 *   3. « Remplacer les « 0 » par une invitation à commencer » ;
 *   4. « Préciser « Objectif : 95 % » et corriger les petits défauts
 *      d'alignement ».
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import {
  downloadedLabel,
  metricOrInvitation,
  notesLabel,
  START_INVITATIONS,
  targetScoreLabel,
} from '../src/lib/emptyStates.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const layout = read('src/components/Layout.tsx');
const dashboard = read('src/screens/DashboardScreen.tsx');
const stats = read('src/screens/StatsScreen.tsx');
const installBanner = read('src/components/MobileDownloadBanner.tsx');
const updatePrompt = read('src/components/AppUpdatePrompt.tsx');
const permissionsDialog = read('src/components/PermissionsDialog.tsx');

/* ------------------------------------------------------------------ */
/* 1. Bannières réduites                                               */
/* ------------------------------------------------------------------ */

test('les bannières ne s’affichent plus sur chaque écran', () => {
  assert.match(layout, /\{!isFocusLocked && screen === 'dashboard' && <AppUpdatePrompt \/>\}/);
  assert.match(layout, /\{!isFocusLocked && screen === 'dashboard' && <MobileDownloadBanner \/>\}/);
  // Et jamais deux bannières empilées en haut de chaque page.
  assert.doesNotMatch(layout, /\{!isFocusLocked && <AppUpdatePrompt \/>\}/);
  assert.doesNotMatch(layout, /\{!isFocusLocked && <MobileDownloadBanner \/>\}/);
});

test('la bannière d’installation tient sur une ligne', () => {
  const section = installBanner.slice(
    installBanner.indexOf('data-testid="mobile-download-banner"') - 400,
    installBanner.indexOf('data-testid="mobile-download-banner"') + 400
  );
  assert.match(section, /flex items-center gap-2/, 'une seule rangée');
  assert.doesNotMatch(section, /items-start/, 'plus de colonne de texte sur trois lignes');
  assert.match(installBanner, /truncate/, 'les textes longs sont tronqués');
  // Le détail complet reste accessible depuis la page de téléchargement.
  assert.match(installBanner, /mobile-banner-full-page/);
  // Dans l'APK, la bannière reste muette (aucune invitation à s'auto-télécharger).
  assert.match(installBanner, /isStandaloneMode\(\) \|\| isInstalledApp\(\)/);
});

test('la bannière de mise à jour tient sur une ligne, le détail reste dans la fenêtre', () => {
  const banner = updatePrompt.slice(
    updatePrompt.indexOf('data-testid="app-update-banner"') - 300,
    updatePrompt.indexOf('data-testid="app-update-banner"') + 500
  );
  assert.match(banner, /flex items-center gap-2/, 'une seule rangée');
  assert.match(updatePrompt, /Mise à jour disponible — \{remote\.releaseId\}/);
  assert.match(updatePrompt, /Une nouvelle version est disponible : tes comptes et ta progression sont conservés\./);
  assert.match(updatePrompt, /data-testid="app-update-now"/);
  // Le dialogue, lui, garde la taille réelle et la garantie de conservation.
  assert.match(updatePrompt, /formatMegaBytes\(remote\.apk\.bytes\)/);
  assert.match(updatePrompt, /tes comptes, ta progression et tes réglages sont conservés/);
});

/* ------------------------------------------------------------------ */
/* 2. Autorisations : après la première session, sans autre marque      */
/* ------------------------------------------------------------------ */

test('la demande d’autorisations attend la première session terminée', () => {
  assert.match(layout, /const firstSessionDone = state\.sessions\.length > 0;/);
  assert.match(layout, /if \(!firstSessionDone \|\| isFocusLocked\) return;/);
  assert.match(layout, /\}, \[activeProfile, firstSessionDone, isFocusLocked, permissionsAutoShown\]\);/);
  // Plus d'ouverture 1,8 s après la connexion.
  assert.doesNotMatch(layout, /}, 1800\);/);
});

test('aucune autre application n’est citée à l’écran', () => {
  const userFacing = [permissionsDialog, layout, dashboard, read('src/lib/permissions.ts'), read('src/lib/notifications.ts'), installBanner, updatePrompt].join('\n');
  assert.doesNotMatch(userFacing, /Duolingo/i);
  assert.match(permissionsDialog, /Ta première session est terminée/);
  assert.match(permissionsDialog, /aucune n’est obligatoire/);
  assert.match(read('src/lib/notifications.ts'), /sans pression/);
});

/* ------------------------------------------------------------------ */
/* 3. Les « 0 » remplacés par une invitation                           */
/* ------------------------------------------------------------------ */

test('aucune mesure vide n’est affichée comme un zéro', () => {
  const sessions = metricOrInvitation({ key: 'sessions', realValue: '0', realSub: 'x', isEmpty: true });
  assert.equal(sessions.value, START_INVITATIONS.sessions.value);
  assert.equal(sessions.empty, true);
  assert.doesNotMatch(sessions.value, /^0/);

  const filled = metricOrInvitation({ key: 'sessions', realValue: '7', realSub: 'Séances', isEmpty: false });
  assert.deepEqual(filled, { value: '7', sub: 'Séances', empty: false }, 'la donnée réelle reprend la main');

  // Chaque invitation est courte et invite vraiment à commencer.
  for (const [key, value] of Object.entries(START_INVITATIONS)) {
    assert.ok(value.value.length > 0 && value.value.length <= 16, `${key}: valeur courte`);
    assert.ok(value.sub.length >= 12, `${key}: explication utile`);
    assert.doesNotMatch(value.value, /^0\b/, `${key}: jamais un zéro`);
  }
  assert.equal(downloadedLabel(0), START_INVITATIONS.downloads.sub);
  assert.equal(notesLabel(0), START_INVITATIONS.notes.value);
  assert.equal(downloadedLabel(3), '3 contenus prêts hors connexion');
  assert.equal(notesLabel(1), '1 note');
});

test('le tableau de bord et les statistiques utilisent ces invitations', () => {
  assert.match(dashboard, /metricOrInvitation\(/);
  assert.match(dashboard, /data-testid="dashboard-kpis"/);
  assert.match(stats, /metricOrInvitation\(/);
  assert.match(stats, /data-testid="stats-kpis"/);
  // Plus de « 0 note(s) », « 0 prêts », ni « 0 j. » en dur.
  assert.doesNotMatch(dashboard, /\$\{state\.notes\.length\} note/);
  assert.doesNotMatch(dashboard, /\$\{downloadedCount\} prêts/);
  // La série n'affiche plus « 0 » dans le bandeau d'accueil.
  assert.match(dashboard, /\{streakDays > 0 \? streakDays : '—'\}/);
});

/* ------------------------------------------------------------------ */
/* 4. Objectif explicite + alignement                                  */
/* ------------------------------------------------------------------ */

test('« Objectif : 95 % » est nommé, sur 100 et sur 20', () => {
  assert.equal(targetScoreLabel(95), 'Objectif de score : 95 % (19/20)');
  assert.equal(targetScoreLabel(75), 'Objectif de score : 75 % (15/20)');
  assert.equal(targetScoreLabel(70), 'Objectif de score : 70 % (14/20)');
  assert.equal(targetScoreLabel(undefined), 'Objectif de score : 75 % (15/20)');
  assert.equal(targetScoreLabel(140), 'Objectif de score : 100 % (20/20)');
  assert.match(dashboard, /data-testid="dashboard-target-score"/);
  assert.match(dashboard, /targetScoreLabel\(activeProfile\?\.targetScore\)/);
  assert.match(stats, /data-testid="stats-target-score"/);
  // La ligne de l'objectif sur le graphique est espacée et nommée.
  assert.match(read('src/components/Charts.tsx'), /Objectif \{targetScore\} %/);
});

test('les cartes de mesure ont une hauteur constante (alignement)', () => {
  for (const [name, source] of [
    ['tableau de bord', dashboard],
    ['statistiques', stats],
  ]) {
    assert.match(source, /min-h-\[2\.1rem\]/, `${name}: valeur sur deux lignes réservée`);
    assert.match(source, /mt-auto/, `${name}: explication poussée en bas`);
    assert.match(source, /flex h-full flex-col/, `${name}: carte pleine hauteur`);
    assert.match(source, /items-start justify-between gap-2/, `${name}: en-tête aligné`);
  }
  // Les titres de matières ne cassent plus l'alignement des cartes.
  assert.match(dashboard, /line-clamp-2 min-h-\[2\.5rem\]/);
});
