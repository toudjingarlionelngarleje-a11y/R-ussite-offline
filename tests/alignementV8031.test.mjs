/**
 * v80.31 — « Il faut que les 2 soient bien alignés. »
 *
 * Deux choses à la fois :
 *
 * 1. **les deux colonnes** de la page d'accueil. La grille `lg:grid-cols-12`
 *    avec `col-span-7 / col-span-5` laissait une colonne se déformer dès qu'un
 *    titre ou un badge était long (le badge « 50 langues · 12 nouvelles »
 *    chevauchait le titre, les fiches matières n'avaient pas la même hauteur,
 *    les gouttières différaient : 24 px entre colonnes, 20 px dans une
 *    colonne) ;
 * 2. **le web et l'application** : même version, même APK, vérifiable en une
 *    commande (`npm run verify:parity`) et visible à l'écran (pastille
 *    « Version … · cloud » sur l'écran de synchronisation).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { localApkSha, localRelease, verifyParity } from '../scripts/verify-parity.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

const dashboard = read('src/screens/DashboardScreen.tsx');

test('les deux colonnes partagent la même grille, sans largeur imposée par le contenu', () => {
  assert.match(
    dashboard,
    /lg:grid-cols-\[minmax\(0,7fr\)_minmax\(0,5fr\)\]/,
    'largeurs `minmax(0, …)` : un titre long ne peut plus décaler la colonne voisine'
  );
  assert.match(dashboard, /data-testid="dashboard-columns"/);
  assert.match(dashboard, /grid gap-5 lg:grid-cols-/, 'gouttière commune et colonnes explicites');
  assert.ok(!/lg:col-span-\d/.test(dashboard), 'plus de col-span : les deux colonnes sont explicites');
});

test('les deux colonnes partagent les mêmes rangées (v80.32)', () => {
  const columns = dashboard.match(/grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6/g) ?? [];
  assert.equal(columns.length, 2, 'les deux colonnes sont des sous-grilles des mêmes rangées');
  assert.match(dashboard, /lg:grid-rows-\[auto_1fr\]/, 'rangée 1 ajustée, rangée 2 étirée à la même hauteur');
  assert.ok(!/grid items-start/.test(dashboard), 'plus d’`items-start` sur la grille : les colonnes s’étirent ensemble');
  assert.match(dashboard, /data-testid="dashboard-column-left"/);
  assert.match(dashboard, /data-testid="dashboard-column-right"/);
});

test('les en-têtes ne peuvent plus se chevaucher', () => {
  // « Langues à apprendre » : le badge reste à droite et ne recouvre jamais le titre.
  assert.match(dashboard, /flex flex-wrap items-start justify-between gap-x-3 gap-y-2/);
  assert.match(dashboard, /shrink-0 whitespace-nowrap rounded-full bg-emerald-700/);
  assert.match(dashboard, /<h2 className="min-w-0 text-base font-bold leading-6/);

  // « Tes matières prioritaires » et « Prochaine session prévue » : même règle.
  const headers = dashboard.match(/flex flex-wrap items-center justify-between gap-x-3 gap-y-1/g) ?? [];
  assert.equal(headers.length, 2);
  assert.match(dashboard, /shrink-0 text-xs font-bold text-blue-700/);
});

test('les fiches matières ont la même hauteur et des badges alignés', () => {
  assert.match(dashboard, /flex h-full items-start justify-between gap-3 rounded-xl border/, 'même hauteur dans la rangée');
  assert.match(dashboard, /mt-auto inline-flex w-fit items-center gap-1 rounded-full/, 'badge aligné en bas');
  assert.match(dashboard, /min-w-0 break-words text-sm font-bold/, 'un nom long passe à la ligne au lieu de pousser');
});

test('la version et le Cloud sont affichés sur l’écran de synchronisation', () => {
  const screen = read('src/screens/StorageSyncScreen.tsx');
  assert.match(screen, /import \{ APP_VERSION \} from '\.\.\/lib\/appVersion'/);
  assert.match(screen, /data-testid="app-version-chip"/);
  assert.match(screen, /Version \{APP_VERSION\}/);
});

test('le contrôle de parité existe et compare dépôt ↔ ligne', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['verify:parity'], 'node scripts/verify-parity.mjs');
  const script = read('scripts/verify-parity.mjs');
  assert.match(script, /app-release\.json/);
  assert.match(script, /get\/reussite-offline\.apk\.sha256/);
  assert.match(script, /version publiée/);
});

test('le dépôt est cohérent avec lui-même (version, code, APK)', () => {
  const versionSource = read('src/lib/appVersion.ts');
  const version = versionSource.match(/APP_VERSION = '([^']+)'/)?.[1];
  const code = Number(versionSource.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
  const manifest = JSON.parse(read('app-release.json'));
  assert.equal(manifest.version, version);
  assert.equal(manifest.code, code);

  const local = localRelease(root);
  assert.equal(local.version, version);
  assert.equal(local.code, code);
  const apkSha = localApkSha(root);
  assert.ok(apkSha, 'APK publié présent dans le dépôt');
  assert.equal(local.sha256, apkSha, 'le manifeste annonce bien l’APK réellement présent');
});

test('un site injoignable est signalé, sans plantage', async () => {
  // `timeoutMs` court : le test ne doit jamais attendre le réseau en CI.
  const result = await verifyParity({ site: 'http://127.0.0.1:9', root, timeoutMs: 1500 });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((f) => /manifeste publié illisible/.test(f)));
  assert.ok(result.failures.some((f) => /empreinte publiée illisible/.test(f)));
  assert.ok(result.report.local, 'le côté dépôt est toujours décrit');
  assert.equal(result.report.remote, undefined, 'aucune comparaison inventée sans réponse');
});

test('l’option `site` pilote réellement les requêtes (site local aligné → 0 échec)', async () => {
  const { createServer } = await import('node:http');
  const local = localRelease(root);
  const apkSha = localApkSha(root);
  const manifest = JSON.stringify({ version: local.version, code: local.code, apk: { sha256: local.sha256 } });

  const server = createServer((req, res) => {
    if (req.url === '/app-release.json') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(manifest);
      return;
    }
    if (req.url === '/get/reussite-offline.apk.sha256') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end(`${apkSha}  reussite-offline.apk\n`);
      return;
    }
    res.writeHead(404).end('introuvable');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const site = `http://127.0.0.1:${server.address().port}`;
  try {
    const aligned = await verifyParity({ site, root, timeoutMs: 2000 });
    assert.deepEqual(aligned.failures, [], `site local aligné : ${aligned.failures.join(' | ')}`);
    assert.equal(aligned.ok, true);
    assert.equal(aligned.report.site, site, 'le rapport nomme bien le site interrogé');
    assert.equal(aligned.report.remote.version, local.version);

    // Un site qui annonce une autre version est bien détecté : la comparaison
    // ne se contente pas de dire « tout va bien ».
    const decale = JSON.stringify({ version: '0.0.0', code: local.code, apk: { sha256: local.sha256 } });
    server.removeAllListeners('request');
    server.on('request', (req, res) => {
      if (req.url === '/app-release.json') {
        res.writeHead(200, { 'content-type': 'application/json' }).end(decale);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/plain' }).end(`${apkSha}  reussite-offline.apk\n`);
    });
    const gap = await verifyParity({ site, root, timeoutMs: 2000 });
    assert.equal(gap.ok, false);
    assert.ok(gap.failures.some((f) => /version publiée 0\.0\.0 ≠ dépôt/.test(f)));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
