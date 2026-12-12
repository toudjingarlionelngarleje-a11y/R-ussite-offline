#!/usr/bin/env node
/**
 * v78.8 — preuve du filtrage des générateurs (lot C″), sur une vague réelle.
 *
 * Le lot C″ consiste à ne générer que la matière ouverte. Avant d’y engager
 * onze générateurs, il faut répondre à deux questions, par la mesure :
 *
 *   1. combien coûte la génération d’une matière ? → `scripts/subject-cost.mjs`
 *   2. si l’on appelle un générateur sur une seule matière, retrouve-t-on
 *      exactement ce que produit la chaîne complète ?
 *
 * Ce script répond à la seconde. Il reconstruit la vague v19 (la première vague
 * d’approfondissement) pour la seule matière `maths`, puis compare **objet par
 * objet** avec le catalogue complet : le même identifiant doit donner le même
 * contenu, au champ près.
 *
 *   node scripts/filter-proof.mjs
 *
 * Rapport : `docs/FILTRAGE-v78.8.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'docs', 'FILTRAGE-v78.8.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'filter-proof-'));

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};
import { buildExtensionV19 } from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'extensionV19', 'builder.ts'))};

const SUBJECT = 'maths';
const subject = catalogue.SUBJECTS.filter((item) => item.id === SUBJECT);
const refs = {
  chapters: new Map(catalogue.CHAPTERS.map((item) => [item.id, item])),
  courses: new Map(catalogue.COURSES.map((item) => [item.id, item])),
  fiches: new Map(catalogue.FICHES.map((item) => [item.id, item])),
  questions: new Map(catalogue.QUESTIONS.map((item) => [item.id, item])),
  flashcards: new Map(catalogue.FLASHCARDS.map((item) => [item.id, item])),
  annales: new Map(catalogue.ANNALES.map((item) => [item.id, item])),
};

const started = performance.now();
const built = buildExtensionV19(
  catalogue.CHAPTERS.filter((item) => item.subjectId === SUBJECT),
  subject
);
const ms = Math.round(performance.now() - started);

const differingFields = (a: any, b: any) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
};

const summary: Record<string, any> = {};
for (const [name, list] of Object.entries({
  chapters: built.chapters,
  courses: built.courses,
  fiches: built.fiches,
  questions: built.questions,
  flashcards: built.flashcards,
  annales: built.annales,
}) as [string, any[]][]) {
  const fields = new Map<string, number>();
  let identical = 0;
  let absent = 0;
  let contentIdentical = 0;
  for (const item of list) {
    const ref = refs[name as keyof typeof refs].get(item.id);
    if (!ref) {
      absent += 1;
      continue;
    }
    const diffs = differingFields(item, ref);
    if (diffs.length === 0) identical += 1;
    for (const field of diffs) fields.set(field, (fields.get(field) ?? 0) + 1);
    const withoutDecorations = (value: any) => {
      const { order, isPremium, ...rest } = value;
      return JSON.stringify(rest);
    };
    if (withoutDecorations(item) === withoutDecorations(ref)) contentIdentical += 1;
  }
  summary[name] = {
    produced: list.length,
    identical,
    contentIdentical,
    absent,
    fields: [...fields].map(([field, count]) => ({ field, count })),
  };
}

const orderExample = (() => {
  const first = built.chapters[0];
  const ref = refs.chapters.get(first?.id);
  return first && ref ? { id: first.id, produced: first.order, catalogue: ref.order } : null;
})();

process.stdout.write(JSON.stringify({ subject: SUBJECT, ms, summary, orderExample }));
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

const result = spawnSync(process.execPath, ['--max-old-space-size=3072', runner], {
  encoding: 'utf8',
  timeout: 300_000,
});
if (result.status !== 0) throw new Error(`Échec de la preuve : ${(result.stderr || '').slice(0, 800)}`);
const data = JSON.parse(result.stdout);

const fr = (value) => value.toLocaleString('fr-FR');
const totalProduced = Object.values(data.summary).reduce((sum, item) => sum + item.produced, 0);
const totalIdentical = Object.values(data.summary).reduce((sum, item) => sum + item.identical, 0);
const totalContent = Object.values(data.summary).reduce((sum, item) => sum + item.contentIdentical, 0);

const rows = Object.entries(data.summary)
  .map(([name, item]) => {
    const fields = item.fields.map((entry) => `\`${entry.field}\` (${entry.count})`).join(', ') || '—';
    return `| ${name} | ${fr(item.produced)} | ${fr(item.identical)} | ${fr(item.contentIdentical)} | ${fields} |`;
  })
  .join('\n');

const report = `# Filtrage des générateurs — preuve sur la vague v19 (v78.8)

**Généré par** \`node scripts/filter-proof.mjs\` — déterministe, sans horodatage.
Il reconstruit la vague v19 pour la seule matière \`${data.subject}\` et compare au
catalogue complet, objet par objet.

## 1. Résultat brut

| Table | Objets reconstruits | Identiques au champ près | Identiques hors \`order\`/\`isPremium\` | Champs divergents |
| --- | --- | --- | --- | --- |
${rows}

Total : **${fr(totalProduced)} objets reconstruits**, **${fr(totalIdentical)} strictement identiques**,
**${fr(totalContent)} identiques** une fois écartés \`order\` et \`isPremium\` (seules décorations
pour les chapitres, QCM et annales).
Durée de la reconstruction : **${data.ms} ms**.

## 2. Pourquoi ça diverge (le point important)

${
  data.orderExample
    ? `Le premier chapitre reconstruit porte l’ordre **${data.orderExample.produced}** alors que le catalogue
lui donne **${data.orderExample.catalogue}**.`
    : ''
}

Le générateur ne décide pas de la numérotation : il la reçoit. Chaque vague
reçoit \`existing\` (tous les chapitres déjà produits) et numérote **à la suite du
maximum de la matière**. En filtrant une seule vague, on lui donne un \`existing\`
qui contient déjà les 600 chapitres de la matière — donc elle repart à 601.

Deuxième divergence, de même nature : \`isPremium\` n’est pas décidé par le
générateur mais par la **chaîne** (\`index.ts\`), qui décore les objets selon la
matière et la vague.

Les divergences de \`sections\` (cours), \`subtitle\` et \`datesReperes\` (fiches),
\`diagramId\` (flashcards) relèvent du même mécanisme : ces champs dépendent du
niveau scolaire attribué au chapitre ou d’un identifiant de schéma distribué par
la chaîne. Les **chapitres, QCM et annales**, eux, sont identiques hors
décorations : leur contenu ne dépend pas de la position.

## 3. Ce que cela change pour le lot C″

Le filtrage est faisable, mais il ne s’écrit pas « appeler chaque générateur avec
une seule matière » : il faut **rejouer la chaîne** en gardant l’historique de la
matière (pour que \`order\` soit le même) et en conservant les décorations de
\`index.ts\`. Les onze vagues restent dans l’ordre ; seule la boucle sur les
matières est restreinte.

C’est un travail encadré, avec une preuve nette à produire : le catalogue filtré
sur une matière doit être **strictement égal** à la part de cette matière dans le
catalogue complet — mêmes identifiants, mêmes textes, mêmes \`order\`,
mêmes drapeaux premium. Tant que cette égalité n’est pas démontrée pour les
250 matières, le chargement paresseux ne doit pas être branché sur
l’application.

## 4. Estimation

- La présente preuve porte sur **une vague** ; il en reste dix, plus les
  dépendances (\`levelCounts\`, \`FULLY_PREMIUM_SUBJECT_IDS\`, liens d’examens).
- Coût mesuré d’une matière générée : voir \`docs/COUT-MATIERE-v78.8.md\`
  (**3 003 objets en 11 ms** avec le moteur de production).
`;

fs.writeFileSync(REPORT, report);
process.stderr.write(
  `\n→ ${fr(totalProduced)} objets reconstruits · ${fr(totalIdentical)} identiques au champ près · ` +
    `${fr(totalContent)} identiques hors décorations · ${data.ms} ms\n→ ${path.relative(ROOT, REPORT)} écrit\n`
);
