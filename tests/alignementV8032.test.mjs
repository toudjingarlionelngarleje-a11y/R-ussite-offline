/**
 * v80.32 — « Ce n'est pas encore fait, arranges ça pour qu'ils soient bien
 * alignés. »
 *
 * La v80.31 avait corrigé les largeurs (`minmax(0, …)`) et les en-têtes qui se
 * chevauchaient, mais laissait le vrai défaut : deux piles indépendantes. La
 * colonne de gauche avait trois cartes, celle de droite deux — la droite
 * s'arrêtait donc bien avant la gauche, avec un grand vide blanc sous « Accès
 * rapides », et les cartes de même rangée ne commençaient ni ne finissaient à la
 * même hauteur.
 *
 * v80.32 : les deux colonnes sont des **sous-grilles** des mêmes rangées
 * (`grid-rows-subgrid`), la dernière rangée est en `1fr` et les deux dernières
 * cartes s'étirent ; « Tes matières prioritaires » sort des colonnes pour une
 * bande pleine largeur. Ce fichier verrouille cette structure, parce qu'un
 * simple `space-y` suffirait à réintroduire le défaut sans rien casser.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const dashboard = readFileSync(join(root, 'src/screens/DashboardScreen.tsx'), 'utf8');

/** Le contenu d'un conteneur : de son `<div` (classe comprise) au repère suivant. */
function zone(testId, endMarker) {
  const marker = dashboard.indexOf(`data-testid="${testId}"`);
  assert.ok(marker > 0, `conteneur ${testId} présent`);
  const start = dashboard.lastIndexOf('<div', marker);
  const end = dashboard.indexOf(endMarker, marker);
  assert.ok(end > marker, `fin du conteneur ${testId} trouvée`);
  return dashboard.slice(start, end);
}

const left = zone('dashboard-column-left', 'data-testid="dashboard-column-right"');
const right = zone('dashboard-column-right', '{/* Bande pleine largeur');

test('chaque colonne porte désormais deux cartes, pas trois contre deux', () => {
  const count = (zone) => (zone.match(/className="hc-card/g) ?? []).length;
  assert.equal(count(left), 2, 'colonne de gauche : défi quotidien + langues');
  assert.equal(count(right), 2, 'colonne de droite : prochaine session + accès rapides');
});

test('les deux colonnes sont des sous-grilles des mêmes rangées', () => {
  for (const zone of [left, right]) {
    assert.match(zone, /grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6/);
  }
  // La grille parente déclare les deux rangées une seule fois : c'est elle qui
  // fixe la hauteur de la rangée 1 et l'étirement de la rangée 2.
  assert.match(dashboard, /grid gap-5 lg:grid-cols-\[minmax\(0,7fr\)_minmax\(0,5fr\)\] lg:grid-rows-\[auto_1fr\] lg:gap-6/);
  assert.ok(
    dashboard.indexOf('lg:grid-rows-[auto_1fr]') < dashboard.indexOf('data-testid="dashboard-column-left"'),
    'la grille parente est déclarée avant ses colonnes'
  );
});

test('la dernière rangée s’étire : les deux bas tombent sur la même ligne', () => {
  // Côté droit, la carte « Accès rapides » remplit la rangée…
  assert.match(right, /hc-card flex h-full flex-col/);
  assert.match(right, /mt-3 grid grid-cols-2 gap-2\.5 lg:flex-1 lg:grid-cols-1 lg:auto-rows-fr/);
  // …et ses quatre raccourcis grandissent au lieu de laisser un vide.
  assert.match(right, /flex items-center justify-between gap-3 rounded-xl border/, 'raccourci étiré');
  assert.equal((right.match(/\{ label: '/g) ?? []).length, 4, 'les 4 raccourcis sont bien là');
  // Côté gauche, la carte « Langues » est un élément de grille : elle occupe
  // toute la rangée 2, donc les deux cartes finissent ensemble.
  assert.match(left, /data-testid="dashboard-languages"/);
});

test('« Tes matières prioritaires » est une bande pleine largeur, hors des colonnes', () => {
  assert.ok(
    !left.includes('Tes matières prioritaires'),
    'la carte ne fait plus partie de la colonne de gauche'
  );
  assert.ok(
    !right.includes('Tes matières prioritaires'),
    'la carte ne fait pas non plus partie de la colonne de droite'
  );
  assert.equal(
    (dashboard.match(/Tes matières prioritaires/g) ?? []).length,
    1,
    'une seule occurrence : le déplacement n’a pas laissé de doublon'
  );
  const band = dashboard.slice(dashboard.lastIndexOf('<div', dashboard.indexOf('data-testid="dashboard-subjects"')));
  assert.match(band, /hc-card mt-5 rounded-2xl border[^"]*lg:mt-6/);
  assert.match(band, /mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4/, '4 fiches par rangée sur desktop');
  // Ses deux bords sont ceux de la grille : même largeur que les colonnes.
  assert.ok(
    dashboard.indexOf('data-testid="dashboard-subjects"') > dashboard.indexOf('data-testid="dashboard-columns"'),
    'la bande suit la grille des deux colonnes'
  );
});

test('une seule échelle de gouttières sur toute la page', () => {
  const zone = dashboard.slice(
    dashboard.indexOf('data-testid="dashboard-columns"') - 400,
    dashboard.indexOf('data-testid="dashboard-subjects"')
  );
  assert.ok((zone.match(/gap-5/g) ?? []).length >= 3, 'grille + deux colonnes : 20 px sur mobile');
  assert.ok((zone.match(/lg:gap-6/g) ?? []).length >= 3, 'grille + deux colonnes : 24 px sur desktop');
  assert.ok(!/space-y-[0-9]/.test(dashboard.slice(dashboard.indexOf('data-testid="dashboard-columns"'), dashboard.indexOf('data-testid="dashboard-subjects"'))),
    'plus de space-y dans les colonnes : l’espacement vient des rangées partagées');
});

test('la structure reste montée : deux colonnes, une bande, aucun conteneur orphelin', () => {
  const order = [
    'data-testid="dashboard-columns"',
    'data-testid="dashboard-column-left"',
    'data-testid="dashboard-column-right"',
    'data-testid="dashboard-subjects"',
  ].map((marker) => dashboard.indexOf(marker));
  assert.ok(order.every((index) => index > 0), 'tous les repères sont présents');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'les repères apparaissent dans l’ordre du rendu');
});
