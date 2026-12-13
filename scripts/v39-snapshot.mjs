#!/usr/bin/env node
/**
 * v79.0 — instantané des annales v39 (lot C″).
 *
 * `buildAnnalesV39` choisissait la matière d’ancrage d’un sujet d’examen en
 * comptant les questions **disponibles** : une matière générée seule recevait
 * donc des annales qui appartenaient ailleurs (quatre sessions du concours
 * ENSTP atterrissaient sur `maths` en mode restreint).
 *
 * L’instantané fige ce que produit le catalogue complet — matière d’ancrage,
 * chapitres et questions retenus — pour que le résultat ne dépende plus du pool
 * chargé. C’est petit (quelques centaines d’annales) et sans effet sur le
 * contenu : on enregistre exactement ce que la génération produisait.
 *
 *   node scripts/v39-snapshot.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'src', 'data', 'extensionV39', 'annalesV39.ts');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'v39-snapshot-'));

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};
const annales = catalogue.ANNALES.filter((item) => item.id.startsWith('annale-v39-'))
  .map((item) => ({
    id: item.id,
    title: item.title,
    examId: item.examId,
    subjectId: item.subjectId,
    chapterIds: item.chapterIds,
    year: item.year,
    difficulty: item.difficulty,
    durationMinutes: item.durationMinutes,
    questionIds: item.questionIds,
    examType: item.examType,
    language: item.language,
    responseFormat: item.responseFormat,
    sizeKb: item.sizeKb,
    shareable: item.shareable,
    countryOrZone: item.countryOrZone,
    instructions: item.instructions,
    bareme: item.bareme,
  }))
  .sort((a, b) => a.id.localeCompare(b.id));
process.stdout.write(JSON.stringify(annales));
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
if (result.status !== 0) throw new Error(`Échec de l’instantané : ${(result.stderr || '').slice(0, 600)}`);

const annales = JSON.parse(result.stdout);
const source = `/**
 * v79.0 — annales v39 figées telles que les produisait le catalogue complet.
 *
 * **Fichier généré** par \`node scripts/v39-snapshot.mjs\` : ne pas éditer à la
 * main. Il existe pour que la matière d’ancrage d’un sujet d’examen ne dépende
 * plus du pool de questions chargé (lot C″, chargement par matière).
 */
import { Annale } from '../../types';

export const V39_ANNALES: Annale[] = ${JSON.stringify(annales, null, 2)};
`;
fs.writeFileSync(TARGET, source);
const bytes = fs.statSync(TARGET).size;
process.stderr.write(
  `\n→ ${annales.length} annales v39 figées · ${Math.round(bytes / 1024)} Ko · ${path.relative(ROOT, TARGET)}\n`
);
