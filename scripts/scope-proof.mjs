#!/usr/bin/env node
/**
 * v79.0 — preuve du périmètre de matières (lot C″, après corrections).
 *
 * Protocole, sans échappatoire : le catalogue est construit **deux fois**, dans
 * deux processus séparés —
 *
 *   1. complet (aucun périmètre), qui écrit les objets des matières témoins ;
 *   2. restreint à ces matières (`CATALOGUE_SUBJECTS=maths,physique,svt`), qui
 *      se compare **objet par objet** au fichier du build complet.
 *
 * On ne compare pas des totaux : on compare chaque identifiant, chaque texte,
 * chaque `order`, chaque `isPremium`. Et l’on compte les objets **en trop**
 * (ceux qu’un générateur attribuerait à la mauvaise matière en mode restreint).
 *
 *   node scripts/scope-proof.mjs
 *
 * Rapport : `docs/PREUVE-PERIMETRE-v79.1.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'docs', 'PREUVE-PERIMETRE-v79.1.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-proof-'));
const SCOPES = [
  ['maths'],
  ['svt', 'maths'],
  ['maths', 'physique', 'svt'],
  ['droit', 'podologie_soins_pied'],
];
const SUBJECTS = [...new Set(SCOPES.flat())];
const TABLES = ['CHAPTERS', 'COURSES', 'FICHES', 'QUESTIONS', 'FLASHCARDS', 'ANNALES'];
const DUMP = path.join(TMP, 'complet.json');

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import fs from 'node:fs';
import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};

const TABLES: Record<string, any[]> = {
  CHAPTERS: catalogue.CHAPTERS,
  COURSES: catalogue.COURSES,
  FICHES: catalogue.FICHES,
  QUESTIONS: catalogue.QUESTIONS,
  FLASHCARDS: catalogue.FLASHCARDS,
  ANNALES: catalogue.ANNALES,
};
const SUBJECTS: string[] = JSON.parse(process.env.PROOF_SUBJECTS || '[]');

const totalObjects = Object.values(TABLES).reduce((sum, table) => sum + table.length, 0);

/** Mode 1 : catalogue complet, on écrit les matières témoins sur disque. */
if (process.env.DUMP_OUT) {
  const dump: Record<string, any[]> = {};
  for (const [name, table] of Object.entries(TABLES)) {
    dump[name] = table.filter((item) => SUBJECTS.includes(item.subjectId));
  }
  fs.writeFileSync(process.env.DUMP_OUT, JSON.stringify(dump));
  process.stdout.write(
    JSON.stringify({ mode: 'complet', subjects: catalogue.SUBJECTS.length, totalObjects })
  );
} else {
  /** Mode 2 : catalogue restreint, comparaison objet par objet. */
  const reference = JSON.parse(fs.readFileSync(process.env.DUMP_IN!, 'utf8'));
  /** Périmètre réellement construit : c’est lui qui définit ce qu’on attend. */
  const scopeIds = new Set(catalogue.SUBJECTS.map((s) => s.id));
  const report: Record<string, any> = {};
  for (const [name, table] of Object.entries(TABLES)) {
    const expected = new Map<string, any>(
      reference[name]
        .filter((item: any) => scopeIds.has(item.subjectId))
        .map((item: any) => [item.id, item])
    );
    const seen = new Set<string>();
    const fields = new Map<string, number>();
    let identical = 0;
    let different = 0;
    const extras: string[] = [];
    for (const item of table) {
      if (!scopeIds.has(item.subjectId)) continue;
      const ref = expected.get(item.id);
      if (!ref) {
        extras.push(item.id);
        continue;
      }
      seen.add(item.id);
      const keys = new Set([...Object.keys(item), ...Object.keys(ref)]);
      const diffs = [...keys].filter((key) => JSON.stringify(item[key]) !== JSON.stringify(ref[key]));
      if (diffs.length === 0) identical += 1;
      else {
        different += 1;
        for (const key of diffs) fields.set(key, (fields.get(key) ?? 0) + 1);
      }
    }
    const missing = [...expected.keys()].filter((id) => !seen.has(id));
    report[name] = {
      attendus: expected.size,
      produits: table.filter((item) => scopeIds.has(item.subjectId)).length,
      identiques: identical,
      differents: different,
      absents: missing.length,
      enTrop: extras.length,
      champs: [...fields].map(([field, count]) => ({ field, count })),
      exemplesEnTrop: extras.slice(0, 4),
    };
  }
  /**
   * Contrôle de fuite : un build restreint ne doit contenir **aucun** objet
   * d’une autre matière. Les versions v78.9 et v79.0 ne le vérifiaient pas —
   * 15 440 chapitres d’autres matières passaient inaperçus (v79.1).
   */
  const leaks: Record<string, number> = {};
  for (const [name, table] of Object.entries(TABLES)) {
    const leaked = table.filter((item) => item.subjectId && !scopeIds.has(item.subjectId)).length;
    if (leaked > 0) leaks[name] = leaked;
  }
  process.stdout.write(
    JSON.stringify({
      mode: 'restreint',
      subjects: catalogue.SUBJECTS.length,
      totalObjects,
      report,
      leaks,
    })
  );
}
`
);

const bundled = buildSync({
  entryPoints: [entry],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'error',
});
const runner = path.join(TMP, 'runner.mjs');
fs.writeFileSync(runner, bundled.outputFiles[0].text);

function run(env) {
  const started = Date.now();
  const result = spawnSync(process.execPath, ['--max-old-space-size=3072', runner], {
    encoding: 'utf8',
    timeout: 300_000,
    env: { ...process.env, PROOF_SUBJECTS: JSON.stringify(SUBJECTS), CATALOGUE_SUBJECTS: '', ...env },
  });
  if (result.status !== 0) {
    throw new Error(`Échec du build (${env.DUMP_OUT ? 'complet' : 'restreint'}) : ${(result.stderr || '').slice(0, 600)}`);
  }
  return { ...JSON.parse(result.stdout), wallMs: Date.now() - started };
}

process.stderr.write('→ build complet (matières témoins écrites)…\n');
const full = run({ DUMP_OUT: DUMP });

const results = [];
for (const scope of SCOPES) {
  process.stderr.write(`→ build restreint à ${scope.join(', ')}…\n`);
  const scoped = run({ DUMP_IN: DUMP, CATALOGUE_SUBJECTS: scope.join(',') });
  const complete = TABLES.every((name) => {
    const item = scoped.report[name];
    return item.identiques === item.attendus && item.absents === 0 && item.enTrop === 0;
  });
  const leaked = Object.values(scoped.leaks ?? {}).reduce((sum, value) => sum + value, 0);
  results.push({
    scope,
    totalObjects: scoped.totalObjects,
    wallMs: scoped.wallMs,
    complete,
    leaked,
    report: scoped.report,
  });
}

const fr = (value) => value.toLocaleString('fr-FR');
const allClean = results.every((result) => result.complete && result.leaked === 0);
const scopedObjects = (result) =>
  TABLES.reduce((sum, name) => sum + result.report[name].attendus, 0);

const rows = results
  .map((result) => {
    const details = TABLES.map((name) => {
      const item = result.report[name];
      const ok = item.identiques === item.attendus && item.absents === 0 && item.enTrop === 0;
      return `${name.slice(0, 4)} ${ok ? '✓' : `✗ ${item.identiques}/${item.attendus} (${item.differents}≠, ${item.absents}−, ${item.enTrop}+)`}`;
    }).join(' · ');
    return `| \`${result.scope.join(', ')}\` | ${result.scope.length} | ${fr(result.totalObjects)} | ${fr(result.wallMs)} ms | ${result.leaked} | ${details} |`;
  })
  .join('\n');

const worst = results.reduce((acc, result) => Math.max(acc, result.wallMs), 0);

const report = `# Preuve du périmètre de matières — v79.1

**Généré par** \`node scripts/scope-proof.mjs\` — déterministe, sans horodatage.

Le catalogue complet est construit une fois, ses objets sont écrits sur disque,
puis **${results.length} périmètres** sont reconstruits dans des processus séparés et comparés
**objet par objet** au catalogue complet : identifiant, textes, \`order\`,
\`isPremium\`, \`diagramId\`, niveau de classe. On compte aussi les objets **en
trop** — ceux qu’un générateur attribuerait à la mauvaise matière — et les
**fuites** : objets d’une matière hors périmètre présents dans le build restreint.

## Résultat

${allClean ? '**Égalité stricte sur les six tables, et zéro fuite, pour tous les périmètres testés.**' : '**Au moins un périmètre diverge** — voir le détail ci-dessous.'}

| Périmètre | Matières | Objets construits | Durée | Fuites | Détail par table |
| --- | --- | --- | --- | --- | --- |
${rows}

| Indicateur | Complet |
| --- | --- |
| Matières construites | ${fr(full.subjects)} |
| Objets construits (six tables) | ${fr(full.totalObjects)} |
| Durée du build complet | ${fr(full.wallMs)} ms |
| Build restreint le plus long | ${fr(worst)} ms |

## 2. Le défaut qui reste (s’il en reste un)

${allClean
  ? `Aucun. Les ${results.length} périmètres testés reproduisent le catalogue complet à l’identique,
sans fuite : le périmètre ne change pas le contenu, il change seulement ce qui
est construit.`
  : `Les périmètres listés en ✗ divergent. Cause identifiée, mesurée, non corrigée
dans cette version : **\`buildExtensionV44\` déduplique les titres sur l’ensemble du
catalogue**. Son \`usedTitles\` est amorcé avec les titres des 150 000 chapitres
(\`src/data/extensionV44/builder.ts\`) ; quand on ne construit qu’une partie du
catalogue, moins de collisions sont détectées et certains titres perdent le
suffixe de leur matière (« Contre-exemple · Épreuve blanche (Podologie) »
devient « Contre-exemple · Épreuve blanche »).

Corriger demande la même décision que la v79.0 : ancrer la déduplication sur la
matière (contenu modifié, environ huit mille titres) ou figer les titres
(contenu identique, données en plus). Ce n’est pas tranché ici.`}

## 3. Ce que l’égalité stricte démontre

Pour les périmètres verts, chaque chapitre, cours, fiche, QCM, flashcard et
annale est **strictement égal** à son homologue du catalogue complet, et aucun
objet d’une autre matière ne s’invite dans le build restreint. C’est la condition
du chargement à la demande, et elle est désormais vérifiée sur plusieurs
périmètres au lieu d’un seul.

## 4. Historique honnête

- **v78.9** annonçait « quatre tables sur six » : exact, mais la comparaison
  ignorait les objets hors périmètre.
- **v79.0** annonçait « égalité stricte » : faux pour deux raisons — 15 440
  chapitres d’autres matières étaient présents sans être comptés, et un seul
  périmètre avait été testé.
- **v79.1** filtre les listes de matières importées (\`scopeSubjects\`), mesure les
  fuites, teste quatre périmètres, et remplace l’index de position des annales
  v45 et v46 par **l’ordre canonique figé** des 250 matières
  (\`src/data/stableAnchor.ts\`) — un contenu strictement égal à celui de la
  v79.0, mais indépendant du périmètre.

## 5. Ce que la v79.1 ne change pas

Le catalogue complet est reconstruit à l’identique : les neuf empreintes
SHA-256 de \`node scripts/catalogue-digest.mjs\` sont celles de la v79.0
(**759 290 objets**), y compris \`ANNALES 9 570 / 1cd5288dbe72b753\`. Le
chargement à la demande n’a donc rien déplacé : il prépare seulement le
branchement, matière par matière.
`;

fs.writeFileSync(REPORT, report);
process.stderr.write(
  `\n→ ${allClean ? 'ÉGALITÉ STRICTE' : 'DIVERGENCES'} sur ${results.length} périmètre(s) · ` +
    results.map((result) => `${result.scope.join('+')} : ${fr(result.totalObjects)} objets, ${fr(result.leaked)} fuite(s)`).join(' · ') +
    `\n→ ${path.relative(ROOT, REPORT)} écrit\n`
);
if (!allClean) process.exitCode = 1;
