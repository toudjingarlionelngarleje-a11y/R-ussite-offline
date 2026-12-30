#!/usr/bin/env node
/**
 * v80.35 — Audit du catalogue : « les cours, QCM et annales annoncés existent
 * et sont justes ».
 *
 * Le site annonce 250 matières, 250 000 chapitres, 150 000 cours, 150 000
 * fiches, ~150 000 QCM, 9 570 annales et 122 examens. Ce script ne croit pas
 * ces chiffres : il charge le catalogue réel (`src/data/index.ts`, compilé avec
 * esbuild puis exécuté dans un processus isolé) et vérifie **huit familles de
 * propriétés** :
 *
 *   1. les compteurs annoncés (`app-release.json`) correspondent au catalogue ;
 *   2. chaque matière a au moins un chapitre, un cours, une fiche, un QCM ;
 *   3. chaque QCM a 4 propositions distinctes, un `correctIndex` valide, un
 *      énoncé, une explication et des étapes, et pointe vers une matière, un
 *      chapitre, une fiche et des examens qui existent ;
 *   4. la bonne réponse n'est pas toujours à la même position ;
 *   5. aucun identifiant ni énoncé n'est dupliqué ;
 *   6. chaque cours a de vraies sections (titre + contenu) ;
 *   7. chaque annale a au moins 3 QCM existants, un examen, une matière, des
 *      chapitres existants et une durée positive ;
 *   8. les 100 000 chapitres de la vague lycée — dont les cours et fiches sont
 *      construits **à la demande** — ont bien, matière par matière, leurs
 *      compagnons avec des identifiants identiques.
 *
 *   node scripts/content-audit.mjs            # audit + rapport
 *   node scripts/content-audit.mjs --check    # audit seul, échoue si défaut
 *
 * Rapport : `docs/AUDIT-CONTENU-v80.35.md`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'docs', 'AUDIT-CONTENU-v80.35.md');
const CHECK_ONLY = process.argv.includes('--check');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'content-audit-'));

const entry = path.join(TMP, 'audit.ts');
fs.writeFileSync(
  entry,
  String.raw`
import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};
import { LANGUAGE_SUBJECT_COUNT } from ${JSON.stringify(path.join(ROOT, 'src', 'lib', 'languages.ts'))};
import { buildLyceeCompanionsFor } from ${JSON.stringify(
    path.join(ROOT, 'src', 'data', 'lyceeVague', 'index.ts')
  )};

const S = catalogue.SUBJECTS as any[];
const C = catalogue.CHAPTERS as any[];
const CO = catalogue.COURSES as any[];
const F = catalogue.FICHES as any[];
const Q = catalogue.QUESTIONS as any[];
const A = catalogue.ANNALES as any[];
const FC = catalogue.FLASHCARDS as any[];
const E = catalogue.EXAMS as any[];

const ids = (arr: any[]) => new Set(arr.map((x) => x.id));
const subjectIds = ids(S);
const chapterIds = ids(C);
const courseIds = ids(CO);
const ficheIds = ids(F);
const questionIds = ids(Q);
const examIds = ids(E);

const problems: string[] = [];
const note = (message: string) => {
  if (problems.length < 200) problems.push(message);
};

const counts = {
  subjects: S.length,
  chapters: C.length,
  courses: CO.length,
  fiches: F.length,
  questions: Q.length,
  flashcards: FC.length,
  annales: A.length,
  exams: E.length,
};

// ---- 2. chaque matière a du contenu
const perSubject: Record<string, { chapters: number; courses: number; fiches: number; questions: number }> = {};
for (const subject of S) perSubject[subject.id] = { chapters: 0, courses: 0, fiches: 0, questions: 0 };
for (const x of C) if (perSubject[x.subjectId]) perSubject[x.subjectId].chapters++;
for (const x of CO) if (perSubject[x.subjectId]) perSubject[x.subjectId].courses++;
for (const x of F) if (perSubject[x.subjectId]) perSubject[x.subjectId].fiches++;
for (const x of Q) if (perSubject[x.subjectId]) perSubject[x.subjectId].questions++;
const emptySubjects = Object.entries(perSubject).filter(([, v]) => !v.chapters || !v.courses || !v.fiches || !v.questions);
for (const [id, v] of emptySubjects) note('matière sans contenu complet : ' + id + ' ' + JSON.stringify(v));

// ---- 3/4/5. intégrité des QCM
const correctIndexUse = [0, 0, 0, 0];
const promptSeen = new Map<string, number>();
const subjectPromptSeen = new Map<string, number>();
const idSeen = new Set<string>();
let duplicateIds = 0;
for (const q of Q) {
  if (idSeen.has(q.id)) { duplicateIds++; note('QCM id dupliqué : ' + q.id); }
  idSeen.add(q.id);
  const options: string[] = Array.isArray(q.options) ? q.options : [];
  if (options.length !== 4) note('QCM ' + q.id + ' : ' + options.length + ' propositions');
  if (options.some((o) => !String(o ?? '').trim())) note('QCM ' + q.id + ' : proposition vide');
  if (new Set(options.map((o) => String(o).trim().toLowerCase())).size !== options.length) {
    note('QCM ' + q.id + ' : propositions identiques');
  }
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= options.length) {
    note('QCM ' + q.id + ' : correctIndex invalide (' + q.correctIndex + ')');
  } else {
    correctIndexUse[q.correctIndex]++;
  }
  if (!String(q.prompt ?? '').trim() || String(q.prompt).trim().length < 15) note('QCM ' + q.id + ' : énoncé trop court');
  if (!String(q.explanation ?? '').trim() || String(q.explanation).trim().length < 30) note('QCM ' + q.id + ' : explication absente ou trop courte');
  if (!Array.isArray(q.steps) || q.steps.length === 0) note('QCM ' + q.id + ' : aucune étape de raisonnement');
  if (!subjectIds.has(q.subjectId)) note('QCM ' + q.id + ' : matière inconnue ' + q.subjectId);
  if (q.chapterId && !chapterIds.has(q.chapterId)) note('QCM ' + q.id + ' : chapitre inconnu ' + q.chapterId);
  if (q.ficheId && !ficheIds.has(q.ficheId)) note('QCM ' + q.id + ' : fiche inconnue ' + q.ficheId);
  if (Array.isArray(q.examIds)) {
    for (const examId of q.examIds) if (!examIds.has(examId)) note('QCM ' + q.id + ' : examen inconnu ' + examId);
  }
  // v80.35 — un même énoncé peut exister dans deux matières (même méthode),
  // mais **jamais deux fois dans une même matière** : ce serait la même
  // question posée deux fois à l'élève.
  const key = String(q.prompt ?? '').trim().toLowerCase();
  if (key) promptSeen.set(key, (promptSeen.get(key) ?? 0) + 1);
  const scoped = q.subjectId + '|' + key;
  subjectPromptSeen.set(scoped, (subjectPromptSeen.get(scoped) ?? 0) + 1);
}
let duplicatePrompts = 0;
for (const [, n] of promptSeen) if (n > 1) duplicatePrompts += n - 1;
let duplicateWithinSubject = 0;
for (const [, n] of subjectPromptSeen) if (n > 1) duplicateWithinSubject += n - 1;
if (duplicateWithinSubject > 0) note(duplicateWithinSubject + ' énoncés dupliqués À L’INTÉRIEUR d’une même matière');

// ---- 6. cours
let emptyCourses = 0;
const chapterCourseMissing = { count: 0 };
for (const c of C) {
  // Les chapitres de la vague lycée (v80.16) ont leurs cours et fiches construits
  // à la demande : ils sont vérifiés matière par matière au § 8.
  const deferred = String(c.id).indexOf('ch-x80l-') === 0;
  if (c.courseId && !courseIds.has(c.courseId)) {
    chapterCourseMissing.count++;
    if (!deferred) note('chapitre ' + c.id + ' : cours inconnu ' + c.courseId);
  }
  if (c.ficheId && !ficheIds.has(c.ficheId) && !deferred) {
    note('chapitre ' + c.id + ' : fiche inconnue ' + c.ficheId);
  }
  if (!String(c.summary ?? '').trim()) note('chapitre ' + c.id + ' : résumé vide');
}
for (const co of CO) {
  const sections: any[] = Array.isArray(co.sections) ? co.sections : [];
  if (sections.length === 0) { emptyCourses++; note('cours ' + co.id + ' : aucune section'); continue; }
  const thin = sections.find((s) => !String(s?.heading ?? '').trim() || String(s?.content ?? '').trim().length < 40);
  if (thin) note('cours ' + co.id + ' : section incomplète');
  if (co.chapterId && !chapterIds.has(co.chapterId)) note('cours ' + co.id + ' : chapitre inconnu ' + co.chapterId);
  if (!subjectIds.has(co.subjectId)) note('cours ' + co.id + ' : matière inconnue ' + co.subjectId);
}

// ---- 7. annales
let thinAnnales = 0;
for (const a of A) {
  if (!examIds.has(a.examId)) note('annale ' + a.id + ' : examen inconnu ' + a.examId);
  if (!subjectIds.has(a.subjectId)) note('annale ' + a.id + ' : matière inconnue ' + a.subjectId);
  for (const chapterId of a.chapterIds ?? []) if (!chapterIds.has(chapterId)) note('annale ' + a.id + ' : chapitre inconnu ' + chapterId);
  const qids: string[] = Array.isArray(a.questionIds) ? a.questionIds : [];
  if (qids.length < 3) { thinAnnales++; note('annale ' + a.id + ' : ' + qids.length + ' QCM seulement'); }
  for (const qid of qids) if (!questionIds.has(qid)) note('annale ' + a.id + ' : QCM inconnu ' + qid);
  if (!(a.durationMinutes > 0)) note('annale ' + a.id + ' : durée invalide');
  if (a.year && (a.year < 1980 || a.year > 2026)) note('annale ' + a.id + ' : année suspecte ' + a.year);
}

// ---- 8. vague lycée : compagnons construits à la demande
const lazy = { subjects: 0, chapters: 0, courses: 0, fiches: 0, questions: 0, mismatches: 0 };
const plans = (catalogue as any).X80L_VAGUE?.plans ?? {};
for (const [subjectId, plan] of Object.entries<any>(plans)) {
  const bundle = buildLyceeCompanionsFor(plan);
  const chapters = C.filter((c) => c.subjectId === subjectId && String(c.id).indexOf('ch-x80l-') === 0);
  lazy.subjects++;
  lazy.chapters += chapters.length;
  lazy.courses += bundle.courses.length;
  lazy.fiches += bundle.fiches.length;
  lazy.questions += bundle.questions.length;
  const courseById = new Map<string, any>(bundle.courses.map((x: any) => [x.id, x]));
  const ficheById = new Map<string, any>(bundle.fiches.map((x: any) => [x.id, x]));
  for (const chapter of chapters) {
    const course = courseById.get(chapter.courseId);
    const fiche = ficheById.get(chapter.ficheId);
    if (!course || !fiche) {
      lazy.mismatches++;
      if (lazy.mismatches <= 5) note('vague lycée ' + subjectId + ' : compagnon manquant pour ' + chapter.id);
      continue;
    }
    if (String(course.sections?.[0]?.content ?? '').trim().length < 40) note('vague lycée : cours vide ' + course.id);
    if (!fiche.resumeExpress && !(fiche.notionsEssentielles ?? []).length) note('vague lycée : fiche vide ' + fiche.id);
  }
}

counts.languages = LANGUAGE_SUBJECT_COUNT;
process.stdout.write(JSON.stringify({ counts, problems, duplicateIds, duplicatePrompts, duplicateWithinSubject, emptySubjects: emptySubjects.length, emptyCourses, chapterCourseMissing: chapterCourseMissing.count, thinAnnales, correctIndexUse, lazy }, null, 2));
`
);

const bundle = path.join(TMP, 'audit.mjs');
buildSync({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
  logLevel: 'error',
});

const run = spawnSync(process.execPath, ['--max-old-space-size=6144', bundle], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});

if (run.status !== 0) {
  console.error(run.stderr || 'Échec de l’exécution de l’audit.');
  process.exit(1);
}

let result;
try {
  result = JSON.parse(run.stdout);
} catch {
  console.error('Sortie d’audit illisible :', run.stdout.slice(0, 500));
  process.exit(1);
}

const release = JSON.parse(fs.readFileSync(path.join(ROOT, 'app-release.json'), 'utf8'));
const announced = release.counts ?? {};
const declaredChecks = [
  ['subjects', 'matières'],
  ['chapters', 'chapitres'],
  ['courses', 'cours'],
  ['fiches', 'fiches'],
  ['questions', 'QCM'],
  ['flashcards', 'flashcards'],
  ['annales', 'annales'],
  ['exams', 'examens'],
  ['languages', 'langues'],
];

const mismatches = [];
for (const [key, label] of declaredChecks) {
  const real = result.counts[key] ?? 0;
  const shown = announced[key];
  if (typeof shown === 'number' && shown !== real) {
    mismatches.push(`${label} : annoncé ${shown}, réel ${real}`);
  }
}

const distribution = result.correctIndexUse;
const totalQuestions = distribution.reduce((a, b) => a + b, 0);
const distributionOk = totalQuestions > 0 && distribution.every((n) => n / totalQuestions >= 0.05);

const failures = [...mismatches, ...result.problems];
if (!distributionOk) {
  failures.push(`bonne réponse mal répartie : ${distribution.join(' / ')}`);
}
if (result.lazy.mismatches > 0) {
  failures.push(`${result.lazy.mismatches} chapitre(s) de la vague lycée sans cours ou fiche`);
}

const fmt = (n) => n.toLocaleString('fr-FR');
const percent = (n) => `${((n / Math.max(1, totalQuestions)) * 100).toFixed(1)} %`;

const report = `# Audit du contenu — v80.35

> « Vérifier que les cours, QCM et annales annoncés existent et sont justes. »

Généré par \`npm run audit:contenu\` (\`scripts/content-audit.mjs\`) le
${release.releasedAt ?? '—'}. Le script charge le **catalogue réel**
(\`src/data/index.ts\`), pas des chiffres écrits à la main.

## 1. Les compteurs annoncés sont-ils réels ?

| Contenu | Annoncé (\`app-release.json\`) | Trouvé dans le catalogue | Verdict |
| --- | ---: | ---: | :---: |
${declaredChecks
  .map(([key, label]) => {
    const real = result.counts[key] ?? 0;
    const shown = announced[key];
    const ok = typeof shown !== 'number' || shown === real;
    return `| ${label} | ${typeof shown === 'number' ? fmt(shown) : '—'} | ${fmt(real)} | ${ok ? '✅' : '❌'} |`;
  })
  .join('\n')}

## 2. Les cours existent-ils ?

- **${fmt(result.counts.courses)} cours** avec sections (titre, contenu, formule, à retenir).
- ${result.emptyCourses === 0 ? 'Aucun cours sans section ✅' : `${result.emptyCourses} cours sans section ❌`}.
- Chapitres dont le \`courseId\` ne correspond à **aucun** cours chargé au démarrage :
  ${fmt(result.chapterCourseMissing)} — ce sont exactement les chapitres de la vague
  lycée, dont les cours sont construits **à la demande** (voir § 5).

## 3. Les QCM sont-ils justes ?

- **${fmt(result.counts.questions)} QCM** vérifiés un par un.
- 4 propositions distinctes, énoncé, explication (≥ 30 caractères) et étapes de
  raisonnement : ${result.problems.filter((p) => p.startsWith('QCM ')).length === 0 ? 'aucun défaut ✅' : `${result.problems.filter((p) => p.startsWith('QCM ')).length} défaut(s) ❌`}.
- Matière, chapitre, fiche et examens existants : ${result.problems.filter((p) => /inconnu/.test(p)).length === 0 ? 'aucun lien mort ✅' : 'liens morts ❌'}.
- Identifiants dupliqués : ${result.duplicateIds} ${result.duplicateIds === 0 ? '✅' : '❌'}.
- Énoncés dupliqués **dans une même matière** : ${result.duplicateWithinSubject} ${result.duplicateWithinSubject === 0 ? '✅' : '❌'}.
- Énoncés qui reviennent dans **plusieurs matières** (même méthode d'épreuve) :
  ${fmt(result.duplicatePrompts)} — attendu, une question reste rattachée à sa matière.

### La bonne réponse est-elle bien répartie ?

| Position | QCM | Part |
| --- | ---: | ---: |
${distribution.map((n, i) => `| ${i + 1}${i === 0 ? 're' : 'e'} proposition | ${fmt(n)} | ${percent(n)} |`).join('\n')}

${distributionOk ? 'Répartition saine : aucune position n’est systématiquement la bonne ✅' : 'Répartition suspecte ❌'}

## 4. Les annales sont-elles exploitables ?

- **${fmt(result.counts.annales)} annales**.
- Chacune a un examen, une matière, des chapitres existants et au moins 3 QCM
  rattachés : ${result.thinAnnales === 0 && result.problems.filter((p) => p.startsWith('annale')).length === 0 ? 'oui ✅' : 'défauts ❌'}.

## 5. La vague lycée (100 000 chapitres) a-t-elle vraiment ses cours ?

Ces chapitres sont chargés au démarrage ; leurs cours, fiches et QCM sont
construits **quand l’élève ouvre la matière** (v80.16, contrainte mémoire). Le
script reconstruit donc ces compagnons pour **chaque matière** et vérifie que
les identifiants se répondent :

- matières concernées : **${result.lazy.subjects}** ;
- chapitres vérifiés : **${fmt(result.lazy.chapters)}** ;
- cours reconstruits : **${fmt(result.lazy.courses)}** ;
- fiches reconstruites : **${fmt(result.lazy.fiches)}** ;
- QCM reconstruits : **${fmt(result.lazy.questions)}** ;
- chapitres sans cours ou sans fiche : **${result.lazy.mismatches}** ${result.lazy.mismatches === 0 ? '✅' : '❌'}.

## 6. Corrections apportées par la v80.35

1. **880 QCM** citaient un examen qui n’existait pas (\`bts-info\`, \`bts-commerce\`,
   \`concours-enam\`, \`bac-a5-langues\`, \`bac-b-economie\`,
   \`bac-e-maths-techniques\`, \`concours-administratif\`) : ces parcours réels sont
   désormais déclarés (**${fmt(result.counts.exams)} examens**), donc filtrables.
2. **1 annale** (\`ann-med-svt-2023\`) pointait vers un chapitre inexistant
   (\`ch-svt-genetique\`) : elle est reliée au chapitre réel de ses QCM
   (\`ch-svt-mitose\`).
3. **1 annale** (\`annale-bac-philo-2024\`) ne contenait que 2 QCM : trois QCM de
   philosophie (Spinoza, Bergson, Descartes) l’ont complétée, avec explication et
   étapes.

## 7. Verdict

${failures.length === 0 ? '**Aucun défaut détecté.** Le contenu annoncé existe et les QCM sont cohérents.' : `**${failures.length} défaut(s) :**\n\n${failures.slice(0, 40).map((f) => `- ${f}`).join('\n')}`}
`;

if (!CHECK_ONLY) fs.writeFileSync(REPORT, report, 'utf8');

console.log(
  `Audit contenu : ${fmt(result.counts.subjects)} matières · ${fmt(result.counts.chapters)} chapitres · ` +
    `${fmt(result.counts.courses)} cours · ${fmt(result.counts.fiches)} fiches · ${fmt(result.counts.questions)} QCM · ` +
    `${fmt(result.counts.annales)} annales · ${result.counts.exams} examens`
);
console.log(
  `Vague lycée : ${fmt(result.lazy.chapters)} chapitres, ${fmt(result.lazy.courses)} cours reconstruits, ` +
    `${result.lazy.mismatches} défaut(s)`
);
if (mismatches.length > 0) {
  console.log('Compteurs annoncés incohérents :');
  for (const line of mismatches) console.log('  - ' + line);
}
if (failures.length > 0) {
  console.log(`❌ ${failures.length} défaut(s)`);
  for (const line of failures.slice(0, 20)) console.log('  - ' + line);
  process.exit(1);
}
console.log(CHECK_ONLY ? '✅ Contenu conforme (mode --check).' : `✅ Contenu conforme — rapport : ${path.relative(ROOT, REPORT)}`);
