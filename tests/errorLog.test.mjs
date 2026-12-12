/**
 * v78.1 — journal local des erreurs.
 *
 * Le journal ne doit jamais conserver un secret (adresse, empreinte, jeton) ni
 * grossir sans limite, et il doit rester utilisable quand le stockage est cassé
 * ou plein (navigation privée, quota, JSON corrompu).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const result = buildSync({
  entryPoints: [new URL('../src/lib/errorLog.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
});

const { ERROR_LOG_KEY, ERROR_LOG_MAX, sanitizeMessage, recordAppError, readAppErrors, clearAppErrors, summarizeAppErrors } =
  await import('data:text/javascript,' + encodeURIComponent(result.outputFiles[0].text));

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

test('une erreur est enregistrée puis relue', () => {
  const storage = memoryStorage();
  const entry = recordAppError(
    {
      message: 'Cannot read properties of undefined',
      stack: 'TypeError: ...\n  at CourseReaderScreen',
      screen: 'course-reader',
      now: '2026-11-22T10:00:00.000Z',
      appVersion: '78.1',
    },
    storage
  );

  assert.equal(entry.screen, 'course-reader');
  const entries = readAppErrors(storage);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].message, 'Cannot read properties of undefined');
  assert.equal(entries[0].appVersion, '78.1');
});

test('les secrets sont neutralisés avant écriture', () => {
  const storage = memoryStorage();
  recordAppError(
    {
      message:
        'Échec pour amina@example.com avec pbkdf2$120000$aabbccddeeff0011$0123456789abcdef0123456789abcdef ' +
        'et Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature',
      screen: 'auth',
    },
    storage
  );

  const raw = storage.getItem(ERROR_LOG_KEY);
  assert.equal(raw.includes('amina@example.com'), false);
  assert.equal(raw.includes('pbkdf2$'), false);
  assert.equal(raw.includes('eyJhbGciOiJIUzI1NiJ9'), false);
  assert.match(raw, /\[adresse\]/);
  assert.match(raw, /\[empreinte\]/);
  assert.match(raw, /\[jeton\]/);
});

test('sanitizeMessage masque aussi les paramètres d’URL sensibles', () => {
  const cleaned = sanitizeMessage('GET /api/supabase/rest?token=abc123&x=1 a échoué');
  assert.equal(cleaned.includes('abc123'), false);
  assert.match(cleaned, /token=\[masqué\]/);
});

test('le journal est plafonné et garde les plus récentes', () => {
  const storage = memoryStorage();
  for (let i = 0; i < ERROR_LOG_MAX + 7; i += 1) {
    recordAppError({ message: `erreur ${i}`, screen: 's', now: `2026-11-22T10:00:${String(i).padStart(2, '0')}.000Z` }, storage);
  }

  const entries = readAppErrors(storage);
  assert.equal(entries.length, ERROR_LOG_MAX);
  assert.equal(entries[0].message, `erreur ${ERROR_LOG_MAX + 6}`);
});

test('un stockage corrompu ou absent ne fait pas planter', () => {
  const broken = {
    getItem: () => '{ pas du json',
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {},
  };

  assert.deepEqual(readAppErrors(broken), []);
  const entry = recordAppError({ message: 'boom', screen: 'x' }, broken);
  assert.equal(entry.message, 'boom');
  assert.deepEqual(readAppErrors(null), []);
  clearAppErrors(null);
});

test('effacer le journal le vide et le résumé reste lisible', () => {
  const storage = memoryStorage();
  recordAppError({ message: 'première', screen: 'a', now: '2026-11-22T10:00:00.000Z' }, storage);
  recordAppError({ message: 'seconde', screen: 'b', now: '2026-11-22T10:01:00.000Z' }, storage);

  const summary = summarizeAppErrors(readAppErrors(storage));
  assert.equal(summary.total, 2);
  assert.equal(summary.lastMessage, 'seconde');
  assert.equal(summary.lastAt, '2026-11-22T10:01:00.000Z');

  clearAppErrors(storage);
  assert.deepEqual(readAppErrors(storage), []);
  assert.equal(storage.getItem(ERROR_LOG_KEY), null);
});
