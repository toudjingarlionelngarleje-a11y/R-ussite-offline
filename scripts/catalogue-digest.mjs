#!/usr/bin/env node
/**
 * v79.1 — empreinte du catalogue complet.
 *
 * Sert de garde-fou au refactor qui transforme `src/data/index.ts` en fabrique :
 * le contenu doit rester **rigoureusement identique**, table par table. On
 * sérialise chaque objet et on l’envoie dans un SHA-256 en flux (pas de tableau
 * géant en mémoire).
 *
 *   node scripts/catalogue-digest.mjs            # affiche l’empreinte
 *   node scripts/catalogue-digest.mjs --write     # l’écrit dans .cache/digest.json
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-digest-'));

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import { createHash } from 'node:crypto';
import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};

const TABLES: Record<string, any[]> = {
  CHAPTERS: catalogue.CHAPTERS,
  COURSES: catalogue.COURSES,
  FICHES: catalogue.FICHES,
  QUESTIONS: catalogue.QUESTIONS,
  FLASHCARDS: catalogue.FLASHCARDS,
  ANNALES: catalogue.ANNALES,
  REVISION_PATHS: catalogue.REVISION_PATHS,
  REVISION_EXPRESS_PATHS: catalogue.REVISION_EXPRESS_PATHS,
};

const digest: Record<string, { hash: string; items: number }> = {};
for (const [name, table] of Object.entries(TABLES)) {
  const hasher = createHash('sha256');
  for (const item of table) hasher.update(JSON.stringify(item)).update('\\n');
  digest[name] = { hash: hasher.digest('hex'), items: table.length };
}
const subjects = createHash('sha256');
for (const subject of catalogue.SUBJECTS) subjects.update(JSON.stringify(subject)).update('\\n');
digest.SUBJECTS = { hash: subjects.digest('hex'), items: catalogue.SUBJECTS.length };
process.stdout.write(JSON.stringify({ digest, total: Object.values(TABLES).reduce((s, t) => s + t.length, 0) }));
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
if (result.status !== 0) throw new Error(`Échec : ${(result.stderr || '').slice(0, 600)}`);
const data = JSON.parse(result.stdout);

const write = process.argv.includes('--write');
if (write) {
  fs.mkdirSync(path.join(ROOT, '.cache'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.cache', 'digest.json'), JSON.stringify(data, null, 2));
}
for (const [name, entry] of Object.entries(data.digest)) {
  process.stdout.write(`${name.padEnd(24)} ${String(entry.items).padStart(7)}  ${entry.hash.slice(0, 16)}\n`);
}
process.stdout.write(`total objets : ${data.total}\n`);
