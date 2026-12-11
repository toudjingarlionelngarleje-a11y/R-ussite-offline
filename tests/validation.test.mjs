/**
 * v76.1 — Tests des schémas de validation (client + proxy).
 *
 * Les schémas client sont écrits en TypeScript : on les transpile à la volée
 * avec esbuild (même procédé que `endpoint.test.mjs`) pour tester exactement le
 * code livré, sans dupliquer les règles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

async function loadTs(relativePath, outName) {
  const source = readFileSync(resolve(root, relativePath), 'utf8');
  const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'es2020' });
  const outPath = resolve(root, '.cache/v761', outName);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, code);
  return import(pathToFileURL(outPath).href);
}

const v = await loadTs('src/lib/validation.ts', 'validation.mjs');
const serverSchemas = await import('../api/_lib/validation.mjs');

/* ------------------------------------------------------------ e-mail */

test('l’e-mail est normalisé (espaces, majuscules)', () => {
  const result = v.validate(v.emailSchema, '  Jean.Dupont@Exemple.COM ');
  assert.equal(result.ok, true);
  assert.equal(result.data, 'jean.dupont@exemple.com');
});

test('les formes déguisées d’e-mail sont refusées', () => {
  for (const input of ['Jean <jean@exemple.com>', 'jean@exemple', 'jean@@exemple.com', 'jean exemple@test.com', '']) {
    assert.equal(v.isValid(v.emailSchema, input), false, input);
  }
});

test('un caractère de contrôle interne est refusé', () => {
  assert.equal(v.isValid(v.emailSchema, 'jean@exem\u0000ple.com'), false);
});

test('une adresse de plus de 254 caractères est refusée', () => {
  const long = `${'a'.repeat(250)}@exemple.com`;
  assert.equal(v.isValid(v.emailSchema, long), false);
});

/* -------------------------------------------------------- mot de passe */

test('le nouveau mot de passe exige 8 caractères', () => {
  assert.equal(v.isValid(v.newPasswordSchema, 'abc1234'), false);
  assert.equal(v.isValid(v.newPasswordSchema, 'abc12345'), true);
});

test('le nouveau mot de passe est borné à 128 caractères', () => {
  assert.equal(v.isValid(v.newPasswordSchema, 'a1'.repeat(65)), false);
});

test('un mot de passe uniforme est refusé', () => {
  assert.equal(v.isValid(v.newPasswordSchema, 'aaaaaaaaaa'), false);
});

test('les caractères de contrôle sont refusés dans un mot de passe', () => {
  assert.equal(v.isValid(v.newPasswordSchema, 'MotDePasse\r\n123'), false);
});

test('la connexion reste possible avec un ancien mot de passe court', () => {
  const result = v.validate(v.loginInputSchema, { email: 'a@b.td', password: '1234' });
  assert.equal(result.ok, true);
  assert.equal(result.data.password, '1234');
});

test('une connexion sans mot de passe est refusée', () => {
  assert.equal(v.isValid(v.loginInputSchema, { email: 'a@b.td', password: '' }), false);
});

/* ---------------------------------------------------------------- nom */

test('le nom est obligatoire et nettoyé', () => {
  assert.equal(v.validate(v.displayNameSchema, '   ').ok, false);
  const ok = v.validate(v.displayNameSchema, '  Jean   Dupont ');
  assert.equal(ok.ok, true);
  assert.equal(ok.data, 'Jean Dupont');
});

test('les chevrons sont interdits dans un nom', () => {
  assert.equal(v.isValid(v.displayNameSchema, '<script>alert(1)</script>'), false);
});

test('un nom de plus de 80 caractères est refusé', () => {
  assert.equal(v.isValid(v.displayNameSchema, 'a'.repeat(81)), false);
});

/* --------------------------------------------------------------- notes */

test('une note vide est refusée', () => {
  assert.equal(v.isValid(v.noteTextSchema, '   '), false);
});

test('une note de 4000 caractères passe, 4001 non', () => {
  assert.equal(v.isValid(v.noteTextSchema, 'a'.repeat(4000)), true);
  assert.equal(v.isValid(v.noteTextSchema, 'a'.repeat(4001)), false);
});

test('sanitizeText retire les caractères de contrôle et coupe la longueur', () => {
  const cleaned = v.sanitizeText('  a\u0000b\r\nc  ', 10);
  assert.equal(cleaned, 'ab\nc');
  assert.equal(v.sanitizeText('x'.repeat(50), 10).length, 10);
});

/* -------------------------------------------------------- identifiants */

test('les identifiants techniques sont contrôlés', () => {
  assert.equal(v.isValid(v.examIdSchema, 'bac-scientifique'), true);
  assert.equal(v.isValid(v.examIdSchema, 'bac scientifique!'), false);
  assert.equal(v.isValid(v.profileIdSchema, 'profile-1712345678901'), true);
  assert.equal(v.isValid(v.profileIdSchema, 'profile 12'), false);
  assert.equal(v.isValid(v.paymentReferenceSchema, 'MM-2026-0042'), true);
  assert.equal(v.isValid(v.paymentReferenceSchema, 'ab'), false);
});

/* ------------------------------------------------------- formulaire */

test('l’inscription retire les champs inconnus et normalise', () => {
  const result = v.validate(v.registrationInputSchema, {
    name: 'Moon',
    email: 'MOON@Exemple.com',
    password: 'MotDePasse123',
    category: 'Élève du secondaire',
    isAdmin: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.data.email, 'moon@exemple.com');
  assert.equal('isAdmin' in result.data, false);
});

test('un refus indique le champ fautif et un message lisible', () => {
  const result = v.validate(v.registrationInputSchema, {
    name: 'Moon',
    email: 'pas-un-email',
    password: 'MotDePasse123',
    category: 'Élève',
  });
  assert.equal(result.ok, false);
  assert.equal(result.field, 'email');
  assert.match(result.message, /e-mail/i);
});

/* ------------------------------------------------------------- proxy */

test('le chemin relayé est borné et sans caractère dangereux', () => {
  const { proxyPathSchema } = serverSchemas;
  assert.equal(proxyPathSchema.safeParse('rest/v1/user_profiles').success, true);
  assert.equal(proxyPathSchema.safeParse('storage/v1/object/avatars/a b.png').success, true);
  for (const bad of ['', 'rest/v1/a"b', 'rest/v1/a\\b', 'rest/v1/<x>', 'rest/v1/a\u0000b', 'a'.repeat(600)]) {
    assert.equal(proxyPathSchema.safeParse(bad).success, false, bad);
  }
});

test('le type de contenu doit être un MIME valide', () => {
  const { contentTypeSchema } = serverSchemas;
  assert.equal(contentTypeSchema.safeParse('application/json').success, true);
  assert.equal(contentTypeSchema.safeParse('application/json; charset=utf-8').success, true);
  assert.equal(contentTypeSchema.safeParse('multipart/form-data; boundary=x').success, true);
  assert.equal(contentTypeSchema.safeParse('application/json<script>').success, false);
  assert.equal(contentTypeSchema.safeParse('json').success, false);
});

test('la taille annoncée doit être numérique', () => {
  const { contentLengthSchema } = serverSchemas;
  assert.equal(contentLengthSchema.safeParse('1024').data, 1024);
  assert.equal(contentLengthSchema.safeParse('12abc').success, false);
  assert.equal(contentLengthSchema.safeParse('-5').success, false);
});

test('une clé publique trop courte est refusée', () => {
  const { apikeySchema, originSchema } = serverSchemas;
  assert.equal(apikeySchema.safeParse('abc').success, false);
  assert.equal(apikeySchema.safeParse('anon-key-de-test-123456').success, true);
  assert.equal(originSchema.safeParse('https://reussite-offline.vercel.app').success, true);
  assert.equal(originSchema.safeParse('https://exemple.com\u0000').success, false);
});

test('parseWith renvoie un refus HTTP structuré', () => {
  const failure = serverSchemas.parseWith(serverSchemas.proxyPathSchema, '', { status: 400, code: 'WAF-PATH-SHAPE' });
  assert.equal(failure.ok, false);
  assert.equal(failure.status, 400);
  assert.equal(failure.code, 'WAF-PATH-SHAPE');
  assert.equal(serverSchemas.parseWith(serverSchemas.proxyPathSchema, 'rest/v1/x').ok, true);
});
