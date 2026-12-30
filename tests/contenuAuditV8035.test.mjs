/**
 * v80.35 — « Vérifier que les cours, QCM et annales annoncés existent et sont
 * justes. »
 *
 * Deux niveaux :
 *
 *   • des contrôles **structurels** (rapides) : les corrections de données de
 *     cette version sont bien présentes, et les chiffres annoncés sur le site
 *     correspondent au manifeste du catalogue ;
 *   • l'**audit complet** (`npm run audit:contenu`), qui charge les 150 148 QCM,
 *     150 000 cours, 9 570 annales et reconstruit les 100 000 cours de la vague
 *     lycée. Il vérifie chaque question une par une. Il est lancé ici (≈ 14 s)
 *     pour qu'une régression de contenu casse la CI, comme le manifeste.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

test('l’audit de contenu est branché et documenté', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['audit:contenu'], 'node scripts/content-audit.mjs');
  const script = read('scripts/content-audit.mjs');
  assert.match(script, /const REPORT = path\.join\(ROOT, 'docs', 'AUDIT-CONTENU-v80\.35\.md'\)/);
  assert.match(script, /buildLyceeCompanionsFor/);
  assert.match(read('docs/AUDIT-CONTENU-v80.35.md'), /Aucun défaut détecté/);
});

test('les chiffres annoncés sur le site sont ceux du catalogue', () => {
  const release = JSON.parse(read('app-release.json'));
  const manifest = JSON.parse(read('src/data/manifest.json'));
  const arrays = manifest.aggregate.arrays;
  for (const [key, arrayName] of [
    ['subjects', 'SUBJECTS'],
    ['chapters', 'CHAPTERS'],
    ['courses', 'COURSES'],
    ['fiches', 'FICHES'],
    ['questions', 'QUESTIONS'],
    ['flashcards', 'FLASHCARDS'],
    ['annales', 'ANNALES'],
    ['exams', 'EXAMS'],
  ]) {
    assert.equal(release.counts[key], arrays[arrayName], `${key} annoncé ≠ catalogue`);
  }
  assert.equal(release.counts.questions, 150148, '3 QCM de philosophie ajoutés à l’annale');
  assert.equal(release.counts.exams, 122, '7 parcours d’examen réellement déclarés');
});

test('les 7 examens manquants sont désormais déclarés', () => {
  const metadata = read('src/data/metadata.ts');
  for (const id of [
    'bts-info',
    'bts-commerce',
    'concours-enam',
    'bac-a5-langues',
    'bac-b-economie',
    'bac-e-maths-techniques',
    'concours-administratif',
  ]) {
    assert.match(metadata, new RegExp(`id: '${id}'`), `${id} doit exister`);
  }
  // Le commentaire explique pourquoi, pour que personne ne les supprime.
  assert.match(metadata, /880 QCM/);
});

test('l’annale de SVT ne pointe plus vers un chapitre inexistant', () => {
  const extended = read('src/data/extendedContent.ts');
  const block = extended.slice(
    extended.indexOf("id: 'ann-med-svt-2023'"),
    extended.indexOf("id: 'ann-med-svt-2023'") + 800
  );
  assert.match(block, /chapterIds: \['ch-svt-mitose', 'ch-bio-enzymes'\]/);
  // La ligne de rattachement ne cite plus l'ancien chapitre (le commentaire, si).
  assert.doesNotMatch(block, /chapterIds: \[[^\]]*ch-svt-genetique/);
});

test('l’annale de philosophie contient cinq QCM rédigés', () => {
  const questions = read('src/data/questions.ts');
  assert.match(questions, /questionIds: \['q-ph-1', 'q-ph-2', 'q-ph-3', 'q-ph-4', 'q-ph-5'\]/);
  for (const id of ['q-ph-3', 'q-ph-4', 'q-ph-5']) {
    assert.match(questions, new RegExp(`id: '${id}'`), `${id} doit exister`);
  }
  // Chaque ajout a une explication et des étapes : c'est la règle du catalogue.
  const block = questions.slice(questions.indexOf("id: 'q-ph-3'"), questions.indexOf('// ==================== DROIT'));
  assert.equal((block.match(/explanation:/g) ?? []).length, 3);
  assert.equal((block.match(/steps:/g) ?? []).length, 3);
});

test('aucune question n’est posée deux fois dans la même matière', () => {
  const engine = read('src/data/extensionV44/engine.ts');
  assert.match(engine, /const uniquePromptTheme = /);
  assert.match(engine, /prompt: treatment\.question\(uniquePromptTheme\(treatment, theme, meta\.label, order\)\)/);
  // Le qualificatif ne s'ajoute que s'il faut distinguer.
  assert.match(engine, /const promptSeen = new Set<string>\(\);/);
});

test('l’audit complet du catalogue passe', () => {
  const out = execFileSync(process.execPath, [join(ROOT, 'scripts', 'content-audit.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 240_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  // `toLocaleString('fr-FR')` insère des espaces insécables : on les normalise.
  const text = out.replace(/[\u00A0\u202F]/g, ' ');
  assert.match(text, /250 matières/);
  assert.match(text, /100 000 chapitres, 100 000 cours reconstruits, 0 défaut\(s\)/);
  assert.match(text, /Contenu conforme/);
});
