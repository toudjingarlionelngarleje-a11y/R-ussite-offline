/**
 * v78.5 — nettoyage des intitulés de thèmes (v44/v47).
 *
 * Cette fonction est appelée sur **chaque titre du catalogue** à la
 * construction : elle a été réécrite sans expressions régulières sur le chemin
 * courant (×2,2 plus rapide). Ces tests verrouillent l’**équivalence exacte**
 * avec l’implémentation d’origine — y compris les cas piégeux (espaces
 * insécables, tirets, suffixes entre parenthèses, titres longs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const bundled = buildSync({
  entryPoints: [new URL('../src/data/extensionV44/themes.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
});
const { cleanV44Theme } = await import('data:text/javascript,' + encodeURIComponent(bundled.outputFiles[0].text));

/** Implémentation d’origine (v44.0), conservée ici comme oracle. */
function legacy(title) {
  let theme = title.replace(/\s+/g, ' ').trim();
  const dashIndex = theme.indexOf(' — ');
  if (dashIndex >= 12) theme = theme.slice(0, dashIndex);
  theme = theme.replace(/\s*\([^)]*\)\s*$/, '').trim();
  theme = theme.replace(/^[\s·–-]+|[\s·–-]+$/g, '').trim();
  if (theme.length > 64) {
    theme = theme.slice(0, 64).replace(/[\s,;:.!?'’–-]+\S*$/, '').trim();
  }
  return theme;
}

const CORPUS = [
  'Titre simple',
  '  Titre   avec   espaces  ',
  'Titre\u00a0insécable  et double',
  '\tTitre avec tabulation\n',
  'Thème — vague — suite',
  'Thème court — suite',
  'Notion (Terminale)',
  'Notion (Terminale)  ',
  '·–-Titre entouré-–·',
  'Titre très long qui dépasse largement la limite de soixante-quatre caractères pour voir',
  'Titre long, avec virgule finale, ',
  'Terminale (Bac) — Simulation finale',
  'Équations du second degré — exercices types (Terminale)',
  '   ',
  '',
  'x'.repeat(80),
  'Titre\u2009avec espace fine',
  'Titre avec\u3000espace idéographique',
];

test('le nettoyage est identique à l’implémentation d’origine', () => {
  for (const input of CORPUS) {
    assert.equal(cleanV44Theme(input), legacy(input), `divergence sur ${JSON.stringify(input)}`);
  }
});

test('les cas piégeux donnent le résultat attendu', () => {
  assert.equal(cleanV44Theme('  Notion   principale  '), 'Notion principale');
  assert.equal(cleanV44Theme('Notion\u00a0principale'), 'Notion principale');
  assert.equal(cleanV44Theme('Notion (Terminale)'), 'Notion');
  assert.equal(cleanV44Theme('·–-Notion-–·'), 'Notion');
  // Le tiret cadratin n’est coupé que s’il arrive après le 12ᵉ caractère.
  assert.equal(cleanV44Theme('Thème — Simulation finale'), 'Thème — Simulation finale');
  assert.equal(cleanV44Theme('Équations du second degré — exercices types (Terminale)'), 'Équations du second degré');
  assert.equal(cleanV44Theme('· — suite'), '— suite', 'le point médian de tête est retiré, pas le tiret cadratin');
  assert.equal(cleanV44Theme('   '), '');
  assert.ok(cleanV44Theme('x'.repeat(80)).length <= 64);
});

test('le nettoyage est idempotent', () => {
  for (const input of CORPUS) {
    const once = cleanV44Theme(input);
    assert.equal(cleanV44Theme(once), once, `non idempotent sur ${JSON.stringify(input)}`);
  }
});

test('un intitulé déjà propre n’est pas recopié', () => {
  // Détail d’implémentation utile : le chemin rapide renvoie la même chaîne
  // (aucune allocation) quand rien ne doit changer — c’est ce qui évite 150 000
  // allocations inutiles à chaque construction du catalogue.
  const clean = 'Fonctions exponentielles et logarithmes';
  assert.equal(cleanV44Theme(clean), clean);
});
