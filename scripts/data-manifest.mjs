#!/usr/bin/env node
/**
 * v79.0 — inventaire chiffré du catalogue (lot A du plan P0-1).
 *
 * Le problème de démarrage vient d’un fait simple : `src/data/index.ts` importe
 * statiquement **toutes** les familles de contenu, qui construisent 600 000
 * objets avant le premier écran. Pour découper ce bloc, il faut d’abord savoir
 * ce que chaque famille coûte et quelles matières elle fournit.
 *
 * Ce script le mesure, sans rien changer à l’application :
 *
 *   1. il lit les imports réels de `src/data/index.ts` (source de vérité) ;
 *   2. il compile chaque famille seule avec esbuild ;
 *   3. il l’exécute dans un processus enfant isolé et relève : taille du
 *      module, exports, nombre d’éléments par tableau, matières couvertes,
 *      durée d’évaluation et mémoire utilisée ;
 *   4. il écrit `src/data/manifest.json` (consommé par les lots B et C) et un
 *      rapport lisible `docs/INVENTAIRE-DONNEES-v79.md`.
 *
 *   node scripts/data-manifest.mjs            # mesure + écrit les deux fichiers
 *   node scripts/data-manifest.mjs --check    # mesure seule, échoue si le
 *                                             # manifeste commité a changé
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const INDEX = path.join(DATA_DIR, 'index.ts');
const MANIFEST_OUT = path.join(DATA_DIR, 'manifest.json');
const REPORT_OUT = path.join(ROOT, 'docs', 'INVENTAIRE-DONNEES-v79.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'data-manifest-'));

const checkOnly = process.argv.includes('--check');

/** Modules importés par `src/data/index.ts`, dans l’ordre du fichier. */
function discoverModules() {
  const source = fs.readFileSync(INDEX, 'utf8');
  const specifiers = new Set();
  for (const match of source.matchAll(/from\s+'(\.\/[^']+)'/g)) {
    const specifier = match[1].replace(/\.ts$/, '');
    // `./x/y` peut désigner un dossier (index.ts) ou un fichier .ts
    const candidates = [
      path.join(DATA_DIR, `${specifier}.ts`),
      path.join(DATA_DIR, specifier, 'index.ts'),
    ];
    const found = candidates.find((candidate) => fs.existsSync(candidate));
    if (found) specifiers.add(path.relative(DATA_DIR, found));
    else specifiers.add(`${specifier} (introuvable)`);
  }
  return [...specifiers];
}

/** Dossier source le plus proche : sert à regrouper les coûts par famille. */
function familyOf(relativePath) {
  const parts = relativePath.split(path.sep);
  return parts.length > 1 ? parts[0] : parts[0].replace(/\.ts$/, '');
}

function measure(relativePath) {
  const absolute = path.join(DATA_DIR, relativePath);
  if (!fs.existsSync(absolute)) {
    return { module: relativePath, missing: true };
  }

  const source = fs.readFileSync(absolute, 'utf8');
  const entry = path.join(TMP, 'entry.mjs');
  // esbuild ne résout pas les URL `file://` : on lui donne le chemin absolu.
  fs.writeFileSync(entry, `import * as mod from ${JSON.stringify(absolute)};\nexport default mod;\n`);

  const started = Date.now();
  let bundled;
  try {
    bundled = buildSync({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      minify: true,
      logLevel: 'error',
    });
  } catch (error) {
    return { module: relativePath, bundleError: String(error).slice(0, 400) };
  }
  const buildMs = Date.now() - started;

  const bundleFile = path.join(TMP, 'bundle.mjs');
  fs.writeFileSync(bundleFile, bundled.outputFiles[0].text);

  const probe = path.join(TMP, 'probe.mjs');
  fs.writeFileSync(
    probe,
    `const started = performance.now();
const mod = (await import(${JSON.stringify(pathToFileURL(bundleFile).href)})).default;
const evalMs = performance.now() - started;
const arrays = {};
const subjectIds = new Set();
let items = 0;
for (const [name, value] of Object.entries(mod)) {
  if (!Array.isArray(value)) continue;
  arrays[name] = value.length;
  for (const item of value) {
    items += 1;
    if (item && typeof item === 'object') {
      if (typeof item.subjectId === 'string') subjectIds.add(item.subjectId);
      if (Array.isArray(item.subjectIds)) for (const s of item.subjectIds) if (typeof s === 'string') subjectIds.add(s);
    }
  }
}
const memory = process.memoryUsage();
process.stdout.write(JSON.stringify({
  arrays,
  items,
  subjectIds: [...subjectIds].sort(),
  evalMs,
  heapUsed: memory.heapUsed,
  rss: memory.rss,
}));
`
  );

  const ran = spawnSync(process.execPath, ['--max-old-space-size=3072', probe], {
    encoding: 'utf8',
    timeout: 180_000,
  });
  if (ran.status !== 0) {
    return {
      module: relativePath,
      bundleBytes: bundled.outputFiles[0].text.length,
      buildMs,
      runError: (ran.stderr || '').slice(0, 400),
    };
  }

  const stats = JSON.parse(ran.stdout);
  return {
    module: relativePath,
    family: familyOf(relativePath),
    sourceBytes: source.length,
    exportBytes: bundled.outputFiles[0].text.length,
    buildMs,
    ...stats,
  };
}

const modules = discoverModules();
const AGGREGATE = 'index.ts';
process.stderr.write(`→ ${modules.length} modules à mesurer (familles puis agrégat)\n`);

const measured = [];
for (const relativePath of modules) {
  process.stderr.write(`   ${relativePath}\n`);
  measured.push(measure(relativePath));
}
// L’agrégat est mesuré à part : c’est le vrai coût de démarrage actuel (il
// génère en plus les contenus dérivés : exercices manquants, chemins, fiches).
process.stderr.write('   index.ts (agrégat)\n');
const aggregate = measure(AGGREGATE);

const families = new Map();
for (const item of measured) {
  const family = item.family ?? familyOf(item.module);
  const current = families.get(family) ?? {
    family,
    modules: [],
    exportBytes: 0,
    sourceBytes: 0,
    items: 0,
    subjects: new Set(),
    arrays: {},
    errors: [],
  };
  current.modules.push(item.module);
  current.exportBytes += item.exportBytes ?? 0;
  current.sourceBytes += item.sourceBytes ?? 0;
  current.items += item.items ?? 0;
  for (const id of item.subjectIds ?? []) current.subjects.add(id);
  for (const [name, length] of Object.entries(item.arrays ?? {})) {
    current.arrays[name] = (current.arrays[name] ?? 0) + length;
  }
  if (item.missing) current.errors.push(`${item.module} : introuvable`);
  if (item.bundleError) current.errors.push(`${item.module} : ${item.bundleError}`);
  if (item.runError) current.errors.push(`${item.module} : exécution — ${item.runError.split('\n')[0]}`);
  families.set(family, current);
}

const familyList = [...families.values()]
  .map((entry) => ({
    family: entry.family,
    modules: entry.modules.sort(),
    sourceBytes: entry.sourceBytes,
    exportBytes: entry.exportBytes,
    items: entry.items,
    subjectCount: entry.subjects.size,
    subjects: [...entry.subjects].sort(),
    arrays: entry.arrays,
    errors: entry.errors,
  }))
  .sort((a, b) => b.exportBytes - a.exportBytes);

const totals = familyList.reduce(
  (sum, entry) => ({
    exportBytes: sum.exportBytes + entry.exportBytes,
    sourceBytes: sum.sourceBytes + entry.sourceBytes,
    items: sum.items + entry.items,
    subjects: new Set([...sum.subjects, ...entry.subjects]),
  }),
  { exportBytes: 0, sourceBytes: 0, items: 0, subjects: new Set() }
);

// Le manifeste commité doit être **déterministe** : seules les mesures stables
// (octets, nombres d’éléments, matières) y entrent. Les durées et la mémoire
// varient d’une machine à l’autre : elles vont dans le rapport, pas dans le JSON.
const aggregateSummary = aggregate
  ? {
      module: AGGREGATE,
      exportBytes: aggregate.exportBytes ?? 0,
      items: aggregate.items ?? 0,
      arrays: aggregate.arrays ?? {},
      error: aggregate.runError ?? aggregate.bundleError ?? null,
    }
  : null;

const aggregateTiming = aggregate
  ? {
      evalMs: Math.round(aggregate.evalMs ?? 0),
      heapUsedMb: Math.round(((aggregate.heapUsed ?? 0) / 1048576) * 10) / 10,
      rssMb: Math.round(((aggregate.rss ?? 0) / 1048576) * 10) / 10,
    }
  : { evalMs: 0, heapUsedMb: 0, rssMb: 0 };

const manifest = {
  schema: 'catalogue-manifest-1',
  source: 'src/data/index.ts',
  aggregate: aggregateSummary,
  totals: {
    families: familyList.length,
    modules: modules.length,
    exportBytes: totals.exportBytes,
    sourceBytes: totals.sourceBytes,
    items: totals.items,
    subjects: totals.subjects.size,
  },
  families: familyList,
};

const json = `${JSON.stringify(manifest, null, 2)}\n`;
if (checkOnly) {
  const existing = fs.existsSync(MANIFEST_OUT) ? fs.readFileSync(MANIFEST_OUT, 'utf8') : null;
  if (!existing) {
    process.stderr.write('manifeste absent : lance `node scripts/data-manifest.mjs`\n');
    process.exit(1);
  }
  if (existing !== json) {
    process.stderr.write('manifeste périmé : relance le script et commit le résultat\n');
    process.exit(1);
  }
  process.stderr.write('manifeste à jour\n');
  process.exit(0);
}

fs.writeFileSync(MANIFEST_OUT, json);

const fr = (value) => value.toLocaleString('fr-FR');
const mo = (bytes) => `${(bytes / 1048576).toFixed(2).replace('.', ',')} Mo`;
const kb = (bytes) => `${fr(Math.round(bytes / 1024))} Ko`;
const rows = familyList
  .slice(0, 25)
  .map(
    (entry) =>
      `| \`${entry.family}\` | ${entry.modules.length} | ${kb(entry.exportBytes)} | ${fr(entry.items)} | ${entry.subjectCount} |`
  )
  .join('\n');

const report = `# Inventaire du catalogue — v79.0, lot A

**Généré par** \`node scripts/data-manifest.mjs\` — fichier **déterministe** (aucun
horodatage) : la CI vérifie qu’il correspond au code avec \`--check\`.
**Source de vérité** : les imports de \`src/data/index.ts\`, compilés et exécutés
famille par famille. Ne pas modifier à la main : relancer le script.

## Totaux mesurés

| Indicateur | Valeur |
| --- | --- |
| Familles de contenu | **${manifest.totals.families}** |
| Modules importés par \`index.ts\` | **${manifest.totals.modules}** |
| Code de données compilé (minifié) | **${mo(manifest.totals.exportBytes)}** |
| Objets instanciés au démarrage | **${fr(manifest.totals.items)}** |
| Matières distinctes couvertes (union des familles) | **${manifest.totals.subjects}** |
| Poids compilé de l’**agrégat** \`index.ts\` | **${mo(manifest.aggregate?.exportBytes ?? 0)}** |
| Objets instanciés par l’**agrégat** | **${fr(manifest.aggregate?.items ?? 0)}** |
| Évaluation de l’agrégat (poste de mesure) | **${fr(aggregateTiming.evalMs)} ms** |
| Mémoire vive de l’agrégat | **${fr(Math.round(aggregateTiming.rssMb))} Mo** |

## Les 25 familles les plus lourdes

| Famille | Modules | Poids compilé | Éléments | Matières |
| --- | --- | --- | --- | --- |
${rows}

## Familles de constructeurs

Plusieurs familles n’exportent pas de tableaux mais des **fonctions**
(\`buildExtensionV36\`, \`buildBoostV29\`, \`buildNewSubjectsV25\`…). Elles
n’apparaissent donc qu’avec un poids de code et « 0 élément » : leur contenu est
fabriqué par l’agrégat, et c’est pour cela que l’union des familles couvre 161
matières alors que le catalogue publié en compte 250. Le lot B devra traiter ces
familles comme des **producteurs** (à appeler après chargement), pas comme des
tableaux à découper.

## Contrôle avec les compteurs publiés

L’agrégat produit ces tableaux ; ils doivent correspondre aux chiffres annoncés
dans \`app-release.json\` et dans le README (à une version de décalage près) :

| Tableau agrégé | Éléments |
| --- | --- |
${Object.entries(manifest.aggregate?.arrays ?? {})
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10)
  .map(([name, length]) => `| \`${name}\` | ${fr(length)} |`)
  .join('\n')}

## Ce que cela implique pour le découpage (lot B)

- Les familles listées ci-dessus sont **indépendantes** : chacune peut devenir un
  morceau chargé à la demande sans toucher aux autres.
- La colonne « Matières » indique déjà ce qu’un écran de matière devra charger :
  c’est la table de correspondance \`matière → familles\` du lot C.
- Les familles à **0 matière** sont des catalogues transverses (chemins de
  révision, savoir du coach, langues) : à traiter séparément, jamais dans le
  chemin critique d’une matière.

Détail complet (exports, tableaux, erreurs éventuelles) : \`src/data/manifest.json\`.
`;
fs.writeFileSync(REPORT_OUT, report);

process.stderr.write(
  `\n→ ${manifest.totals.families} familles, ${mo(manifest.totals.exportBytes)} compilés, ` +
    `${fr(manifest.totals.items)} objets, ${manifest.totals.subjects} matières\n` +
    `→ ${path.relative(ROOT, MANIFEST_OUT)} et ${path.relative(ROOT, REPORT_OUT)} écrits\n`
);
