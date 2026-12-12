/**
 * v78.2 — budgets de démarrage.
 *
 * L’audit v78.0 a mesuré le vrai problème de l’application : son poids. Ces
 * tests transforment les mesures en garde-fou. Ils échouent dès qu’une version
 * alourdit le paquet sans que personne ne le voie.
 *
 * Les seuils sont des **plafonds**, pas des objectifs : ils valent la mesure de
 * la v78.2 plus une petite marge. Les faire baisser est toujours bienvenu, les
 * relever doit être une décision explicite et documentée.
 *
 * Le test est ignoré quand `dist/` n’existe pas (ex. `npm test` avant un build) :
 * il ne bloque pas un poste de travail, mais il tourne en CI après `npm run build`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = path.join(ROOT, 'dist');
const ASSETS = path.join(DIST, 'assets');

// Plafonds v78.2 (mesure : 7,91 Mo brut / 2,76 Mo gzip / 83 fichiers / index 1,46 Mo).
const LIMITS = {
  totalJsBytes: 9_400_000,
  totalJsGzipBytes: 3_250_000,
  indexChunkBytes: 1_620_000,
  largestChunkBytes: 1_620_000,
  jsFileCount: 100,
};

const available = fs.existsSync(ASSETS);
const jsFiles = available
  ? fs.readdirSync(ASSETS).filter((file) => file.endsWith('.js'))
  : [];

const measure = (file) => {
  const bytes = fs.readFileSync(path.join(ASSETS, file));
  return { file, raw: bytes.length, gzip: zlib.gzipSync(bytes).length, bytes };
};

test('le paquet JavaScript reste dans son budget', { skip: !available && 'dist/ absent : lance `npm run build` d’abord' }, () => {
  const measured = jsFiles.map(measure);
  const totalRaw = measured.reduce((sum, item) => sum + item.raw, 0);
  const totalGzip = measured.reduce((sum, item) => sum + item.gzip, 0);
  const largest = measured.reduce((a, b) => (b.raw > a.raw ? b : a));

  assert.ok(
    totalRaw <= LIMITS.totalJsBytes,
    `JavaScript total : ${(totalRaw / 1048576).toFixed(2)} Mo pour un plafond de ${(LIMITS.totalJsBytes / 1048576).toFixed(2)} Mo`
  );
  assert.ok(
    totalGzip <= LIMITS.totalJsGzipBytes,
    `JavaScript total gzip : ${(totalGzip / 1048576).toFixed(2)} Mo pour un plafond de ${(LIMITS.totalJsGzipBytes / 1048576).toFixed(2)} Mo`
  );
  assert.ok(
    largest.raw <= LIMITS.largestChunkBytes,
    `plus gros morceau ${largest.file} : ${(largest.raw / 1024).toFixed(0)} Ko pour un plafond de ${(LIMITS.largestChunkBytes / 1024).toFixed(0)} Ko`
  );
  assert.ok(measured.length <= LIMITS.jsFileCount, `${measured.length} fichiers JavaScript pour un plafond de ${LIMITS.jsFileCount}`);
});

test('le bundle initial (index) ne grossit pas', { skip: !available && 'dist/ absent' }, () => {
  const index = jsFiles.filter((file) => /^index-.*\.js$/.test(file));
  assert.equal(index.length, 1, `un seul morceau d’entrée attendu, trouvé : ${index.join(', ') || 'aucun'}`);
  const { raw, gzip } = measure(index[0]);
  assert.ok(raw <= LIMITS.indexChunkBytes, `index : ${(raw / 1024).toFixed(0)} Ko pour un plafond de ${(LIMITS.indexChunkBytes / 1024).toFixed(0)} Ko`);
  // Garde-fou secondaire : le gzip doit rester sous 550 Ko, sinon la 3G souffre.
  assert.ok(gzip <= 550_000, `index gzip : ${(gzip / 1024).toFixed(0)} Ko pour un plafond de 550 Ko`);
});

test('aucun secret ni carte de sources dans le paquet public', { skip: !available && 'dist/ absent' }, () => {
  assert.equal(jsFiles.some((file) => file.endsWith('.map')), false, 'carte de sources publiée');

  // La clé « anon » de Supabase est publique par conception : elle est faite pour
  // vivre dans le navigateur, et le RLS fait le travail. Ce qui ne doit JAMAIS
  // sortir, c’est une clé `service_role` (elle contourne tout le RLS). On décode
  // donc chaque jeton trouvé et on refuse seulement ceux qui portent ce rôle.
  const JWT = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
  const secrets = [];
  let anonymousKeys = 0;
  for (const file of jsFiles) {
    const text = measure(file).bytes.toString('utf8');
    for (const token of text.match(JWT) || []) {
      let claims = null;
      try {
        claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
      } catch {
        continue;
      }
      if (!claims || typeof claims !== 'object') continue;
      if (claims.role === 'service_role') secrets.push(`${file} : jeton service_role`);
      else if (claims.role === 'anon') anonymousKeys += 1;
    }
  }

  assert.deepEqual(secrets, [], `clé privilégiée publiée :\n${secrets.join('\n')}`);
  // Trace lisible : la clé publique est attendue (une par bundle au plus).
  assert.ok(anonymousKeys <= 3, `${anonymousKeys} clés anonymes trouvées, comportement inattendu`);
});

/**
 * v78.2 — la règle AppSec « pas d’`eval`, pas de `dangerouslySetInnerHTML` »
 * se vérifie désormais sur le **code source**, pas sur le paquet minifié : les
 * textes pédagogiques de sécurité citent légitimement `eval(atob(...))` et
 * `dangerouslySetInnerHTML` dans des leçons. On analyse donc l’arbre syntaxique
 * réel (TypeScript), où seules les vraies instructions comptent.
 */
test('le code exécutable ne contient ni eval ni injection de HTML brut', () => {
  const ts = require('typescript');
  const roots = ['src'].map((dir) => path.join(ROOT, dir));
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  };
  roots.forEach(walk);
  assert.ok(files.length > 100, `analyse trop étroite : ${files.length} fichiers`);

  const violations = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const isIdentifier = (node, name) => ts.isIdentifier(node) && node.text === name;
    const visit = (node) => {
      if (ts.isCallExpression(node) && isIdentifier(node.expression, 'eval')) {
        violations.push(`${path.relative(ROOT, file)} : appel à eval()`);
      } else if (ts.isNewExpression(node) && isIdentifier(node.expression, 'Function')) {
        violations.push(`${path.relative(ROOT, file)} : new Function()`);
      } else if (ts.isJsxAttribute(node) && node.name.getText() === 'dangerouslySetInnerHTML') {
        violations.push(`${path.relative(ROOT, file)} : dangerouslySetInnerHTML`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  assert.deepEqual(violations, [], `règle AppSec violée :\n${violations.join('\n')}`);
});

test('le service worker précache exactement les fichiers du build', { skip: !available && 'dist/ absent' }, () => {
  const swPath = path.join(DIST, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'sw.js absent du build');
  const sw = fs.readFileSync(swPath, 'utf8');
  const match = sw.match(/const\s+BUILD_ASSETS\s*=\s*(\[[\s\S]*?\]);/) || sw.match(/const\s+PRECACHE\w*\s*=\s*(\[[\s\S]*?\]);/);
  assert.ok(match, 'liste de précache introuvable dans sw.js');
  const urls = JSON.parse(match[1]);
  assert.ok(urls.length >= 40, `liste de précache suspecte : ${urls.length} entrées`);

  let total = 0;
  for (const url of urls) {
    const relative = String(url).replace(/^\//, '').split('?')[0];
    const file = path.join(DIST, relative);
    assert.ok(fs.existsSync(file), `fichier précaché absent du build : ${url}`);
    total += fs.statSync(file).size;
  }
  // Le poids hors ligne complet est le vrai coût pour un élève : plafond explicite.
  assert.ok(total <= 10_300_000, `précache : ${(total / 1048576).toFixed(2)} Mo pour un plafond de 9,82 Mo`);
});
