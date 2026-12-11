/**
 * v76.5 — Mode de lecture par l’IA : autorisation préalable, découpage du
 * cours et des exercices, moteur de lecture.
 *
 * Les fonctions testées sont celles qui décident **ce qui est lu** et **ce qui
 * est prononcé** : elles sont pures, déterministes et sans réseau.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const source = readFileSync(new URL('../src/lib/aiReader.ts', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'es2022' });

const {
  AI_READER_CONSENT_KEY,
  AI_READER_CONSENT_VERSION,
  normalizeForSpeech,
  splitIntoSentences,
  buildAiReaderScript,
  estimateReadingSeconds,
  describeReadingDuration,
  readAiReaderConsent,
  grantAiReaderConsent,
  revokeAiReaderConsent,
  hasAiReaderConsent,
  detectAiReaderBackend,
  AiReaderEngine,
} = await import('data:text/javascript,' + encodeURIComponent(code));

/* ————— petit localStorage de test ————— */
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

const demoCourse = {
  courseTitle: 'Dérivation et tangentes',
  subjectName: 'Mathématiques',
  classLabel: '1ère S',
  objectives: ['Calculer une dérivée', 'Interpréter le nombre dérivé'],
  sections: [
    {
      heading: 'Nombre dérivé',
      content: 'Le nombre dérivé mesure la pente de la tangente.',
      deepExplanation: 'On calcule la limite du taux d’accroissement.',
      keyTakeaway: 'f′(a) = 2a pour f(x) = x²',
      formula: 'f′(a) = lim (f(a+h) − f(a)) / h',
    },
    {
      heading: 'Tangente',
      content: 'La tangente en a a pour équation y = f(a) + f′(a)(x − a).',
      deepExplanation: 'Elle approche la courbe au voisinage du point.',
      keyTakeaway: 'Une seule tangente par point.',
    },
  ],
  exercises: [
    {
      number: 1,
      title: 'Dériver un polynôme',
      prompt: 'Soit f(x) = 3x² + 2x − 1. Calculer f′(x).',
      tasks: ['Dériver chaque terme', 'Simplifier le résultat'],
      hint: 'La dérivée de x² est 2x.',
      solutionSteps: ['On dérive terme à terme.', 'f′(x) = 6x + 2.'],
      modelAnswer: 'f′(x) = 6x + 2.',
    },
    {
      number: 2,
      title: 'Équation de tangente',
      prompt: 'Donner l’équation de la tangente en x = 1.',
      tasks: ['Calculer f(1) et f′(1)'],
      hint: 'Utilise la formule de la tangente.',
      solutionSteps: ['f(1) = 4.', 'f′(1) = 8.'],
      modelAnswer: 'y = 8x − 4.',
    },
  ],
  recap: ['Une dérivée est une limite.', 'La tangente est une droite.'],
};

test('normalizeForSpeech rend la notation lisible et retire le Markdown', () => {
  const text = normalizeForSpeech(
    '## Titre\n**Point clé** : x² ≥ 0 → √x ; 50% des cas = 3×2.'
  );
  assert.ok(!text.includes('*'), 'les astérisques Markdown sont retirées');
  assert.ok(!text.includes('#'), 'les dièses de titre sont retirés');
  assert.ok(text.includes('au carré'), 'x² se lit « au carré »');
  assert.ok(text.includes('supérieur ou égal à'), '≥ est épelé');
  assert.ok(text.includes('vers'), 'la flèche est rendue par « vers »');
  assert.ok(text.includes('pour cent'), 'le pourcentage est épelé');
  assert.ok(text.includes('égale'), 'le signe = est épelé');
  assert.ok(text.includes('fois'), 'le signe × est épelé');
});

test('normalizeForSpeech neutralise le HTML au lieu de l’interpréter', () => {
  const text = normalizeForSpeech('<script>alert(1)</script>Bonjour <b>le cours</b>');
  assert.ok(!text.includes('<'), 'aucune balise ne subsiste');
  assert.ok(text.includes('Bonjour'));
});

test('splitIntoSentences respecte la longueur maximale et ne perd aucun mot', () => {
  const long = 'a'.repeat(0) + 'Le nombre dérivé est une limite. ' + 'x'.repeat(400);
  const chunks = splitIntoSentences(long, 120);
  assert.ok(chunks.length > 1, 'le texte long est découpé');
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 120, `phrase trop longue : ${chunk.length}`);
  }
  const words = chunks.join(' ').replace(/\s+/g, ' ').trim();
  assert.ok(words.startsWith('Le nombre dérivé est une limite.'));
  assert.equal(words.replace(/x/g, '').trim(), 'Le nombre dérivé est une limite.', 'aucun mot perdu');
});

test('le script « cours » ne contient aucune partie d’exercice', () => {
  const script = buildAiReaderScript(demoCourse, { scope: 'course' });
  assert.ok(script.segments.length > 0);
  assert.equal(script.segments.filter((s) => s.kind === 'exercise').length, 0);
  assert.ok(script.segments.some((s) => s.kind === 'section'));
  assert.ok(script.segments.some((s) => s.kind === 'formula'), 'la formule est lue à part');
  assert.equal(script.includesSolutions, false);
});

test('le script « exercices » lit les énoncés et masque les corrigés par défaut', () => {
  const script = buildAiReaderScript(demoCourse, { scope: 'exercises' });
  const exercises = script.segments.filter((s) => s.kind === 'exercise');
  assert.equal(exercises.length, 2, 'les deux exercices sont présents');
  assert.ok(exercises[0].text.includes('Dériver chaque terme'), 'les consignes sont lues');
  assert.equal(script.segments.filter((s) => s.kind === 'solution').length, 0);
  assert.ok(!script.segments.some((s) => s.kind === 'section'), 'aucune section de cours');
});

test('le script « tout » avec corrigés ajoute les corrigés demandés', () => {
  const script = buildAiReaderScript(demoCourse, { scope: 'all', includeSolutions: true });
  const solutions = script.segments.filter((s) => s.kind === 'solution');
  assert.equal(solutions.length, 2);
  assert.ok(solutions[0].text.includes('6x + 2'), 'le corrigé rédigé est lu');
  assert.ok(script.characters > 0);
  assert.ok(script.estimatedSeconds > 0);
  assert.equal(script.includesSolutions, true);
});

test('chaque partie du script porte un libellé et un texte non vide', () => {
  for (const scope of ['course', 'exercises', 'all']) {
    const script = buildAiReaderScript(demoCourse, { scope, includeSolutions: true });
    for (const segment of script.segments) {
      assert.ok(segment.id.length > 0);
      assert.ok(segment.label.length > 0);
      assert.ok(segment.text.trim().length > 0);
      assert.ok(!Number.isNaN(segment.text.length));
    }
  }
});

test('durée de lecture : plus la vitesse augmente, plus la durée baisse', () => {
  const slow = estimateReadingSeconds(1400, 0.8);
  const normal = estimateReadingSeconds(1400, 1);
  const fast = estimateReadingSeconds(1400, 1.4);
  assert.ok(slow > normal && normal > fast);
  assert.equal(estimateReadingSeconds(0, 1), 1, 'jamais de durée nulle');
  const script = buildAiReaderScript(demoCourse, { scope: 'all' });
  assert.ok(describeReadingDuration(script, 1).length > 0);
});

test('sans autorisation, aucun consentement n’est enregistré', () => {
  memory.clear();
  assert.equal(readAiReaderConsent(), null);
  assert.equal(hasAiReaderConsent(), false);
  assert.equal(memory.has(AI_READER_CONSENT_KEY), false, 'rien n’est écrit sans accord');
});

test('l’autorisation est datée, versionnée, puis révocable', () => {
  memory.clear();
  const record = grantAiReaderConsent('reader', 'web');
  assert.equal(record.version, AI_READER_CONSENT_VERSION);
  assert.equal(record.source, 'reader');
  assert.ok(!Number.isNaN(Date.parse(record.grantedAt)));
  assert.equal(hasAiReaderConsent(), true);

  const stored = readAiReaderConsent();
  assert.equal(stored.backend, 'web');

  revokeAiReaderConsent();
  assert.equal(readAiReaderConsent(), null);
  assert.equal(hasAiReaderConsent(), false);
});

test('une autorisation d’une autre version de politique est ignorée', () => {
  memory.clear();
  memory.set(
    AI_READER_CONSENT_KEY,
    JSON.stringify({ version: '2020-01-01', grantedAt: new Date().toISOString(), backend: 'web', source: 'reader' })
  );
  assert.equal(readAiReaderConsent(), null, 'la version doit correspondre');
});

test('sans moteur vocal, l’application l’annonce au lieu de planter', () => {
  const backend = detectAiReaderBackend();
  assert.equal(backend.id, 'none');
  assert.equal(backend.canRead, false);
  assert.ok(backend.detail.length > 10);

  const engine = new AiReaderEngine();
  const states = [];
  engine.subscribe((state) => states.push(state.status));
  engine.start(buildAiReaderScript(demoCourse, { scope: 'course' }), 1);
  const state = engine.getState();
  assert.equal(state.status, 'error');
  assert.ok(state.message.includes('voix') || state.message.length > 0);
  assert.ok(states.includes('error'));
  engine.destroy();
});

test('le moteur repart de zéro après un arrêt', () => {
  const engine = new AiReaderEngine();
  engine.stop();
  assert.equal(engine.getState().status, 'idle');
  assert.equal(engine.getState().progress, 0);
  engine.destroy();
});

/* ————————— v76.6 : lecture continue, sans saut ni redite ————————— */

const { AiReaderEngine: EngineV766 } = await import(
  'data:text/javascript,' + encodeURIComponent(code)
);

function fakeNativeWindow() {
  const spoken = [];
  const pending = [];
  globalThis.window = {
    ReussiteTts: {
      ttsStatus: () => 'ready',
      isSpeaking: () => false,
      speak(text, rate, id) {
        spoken.push(text);
        pending.push(id);
        return true;
      },
      stopSpeaking() {},
    },
  };
  return {
    spoken,
    /** Simule la fin de la phrase en cours. */
    done() {
      const id = pending.shift();
      globalThis.window.__reussiteTtsEvent({ event: 'done', id });
    },
    /** Simule une erreur du moteur sur la phrase en cours. */
    error() {
      const id = pending.shift();
      globalThis.window.__reussiteTtsEvent({ event: 'error', id });
    },
    stopped() {
      globalThis.window.__reussiteTtsEvent({ event: 'stopped', id: '' });
    },
  };
}

test('la lecture native suit toutes les phrases, dans l’ordre, jusqu’au bout', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  const script = buildAiReaderScript(demoCourse, { scope: 'all', includeSolutions: true });
  engine.start(script, 1);
  let guard = 0;
  while (engine.getState().status === 'playing' && guard < 500) {
    fake.done();
    guard += 1;
  }
  assert.equal(engine.getState().status, 'finished');
  assert.equal(engine.getState().progress, 1);
  assert.ok(fake.spoken.length > 10, 'toutes les phrases ont été prononcées');
  // Aucune phrase ne manque : le texte lu est exactement le script, dans l’ordre.
  const expected = script.segments.flatMap((segment) => splitIntoSentences(segment.text));
  assert.deepEqual(fake.spoken, expected, 'aucune phrase sautée, aucune répétition');
  engine.destroy();
});

test('une erreur du moteur ne saute pas la phrase : elle est reprise', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  const script = buildAiReaderScript(demoCourse, { scope: 'course' });
  engine.start(script, 1);
  const firstText = fake.spoken[0];

  fake.error();
  assert.equal(engine.getState().status, 'playing', 'la lecture continue');
  assert.equal(fake.spoken.length, 2);
  assert.equal(fake.spoken[1], firstText, 'la même phrase est reprise, pas la suivante');
  engine.destroy();
});

test('deux échecs de suite mettent en pause sans avancer', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  const script = buildAiReaderScript(demoCourse, { scope: 'course' });
  engine.start(script, 1);
  fake.error();
  fake.error();
  const state = engine.getState();
  assert.equal(state.status, 'paused');
  assert.equal(state.progress, 0, 'aucune phrase n’a été sautée');
  assert.ok(state.message.includes('Aucune phrase'));
  engine.destroy();
});

test('une interruption du téléphone met en pause au même endroit', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  const script = buildAiReaderScript(demoCourse, { scope: 'course' });
  engine.start(script, 1);
  fake.done();
  fake.done();
  const before = engine.getState();
  fake.stopped();
  const after = engine.getState();
  assert.equal(after.status, 'paused');
  assert.equal(after.segmentIndex, before.segmentIndex);
  assert.equal(after.progress, before.progress);
  engine.destroy();
});

test('changer la vitesse ne relit pas la phrase en cours', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  engine.start(buildAiReaderScript(demoCourse, { scope: 'course' }), 1);
  const countBefore = fake.spoken.length;
  engine.setRate(1.4);
  assert.equal(engine.getState().rate, 1.4);
  assert.equal(fake.spoken.length, countBefore, 'aucune nouvelle lecture déclenchée');
  engine.destroy();
});

test('le périmètre peut reprendre à une partie précise, sans repartir du début', () => {
  const fake = fakeNativeWindow();
  const engine = new EngineV766();
  const script = buildAiReaderScript(demoCourse, { scope: 'course' });
  engine.start(script, 1, { startAtSegmentIndex: 2 });
  assert.ok(fake.spoken.length >= 1);
  const start = fake.spoken.join(' ');
  assert.ok(start.includes('Section 1'), 'la lecture commence à la section demandée');
  assert.ok(!start.includes('Lecture par l’IA'), 'elle ne repart pas de la présentation');
  engine.destroy();
});

test('les inégalités mathématiques ne sont pas prises pour du HTML', () => {
  const text = normalizeForSpeech('Si 0 < x < 1 alors a<b<c et <script>alert(1)</script>');
  assert.ok(text.includes('0 < x < 1'), 'les inégalités sont conservées');
  assert.ok(!text.includes('script'), 'les vraies balises sont retirées');
});
