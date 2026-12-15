/**
 * v80.15 — « Ça ne prend pas » : le bouton Turso ne faisait rien, sans rien dire.
 *
 * Défaut mesuré sur l’application livrée (v80.14) :
 *   • `GET /api/data?probe=1` répondait `{ok:true, reachable:true, installed:false}`
 *     — la connexion Turso fonctionnait, mais les tables n’existaient pas ;
 *   • dans l’espace Propriétaire, les deux boutons étaient `disabled` tant que
 *     l’appel authentifié n’avait pas répondu `configured:true`. Un clic ne
 *     produisait donc **ni action ni message** : impossible de savoir quoi faire.
 *
 * Ce que ces tests verrouillent :
 *   1. **le schéma se crée tout seul** pour le Propriétaire, côté serveur — donc
 *      aussi depuis l’APK v80.14 déjà installé — et uniquement par
 *      `create … if not exists` (aucune donnée lue, modifiée ni supprimée) ;
 *   2. **plus aucun bouton muet** : chaque bouton connaît sa raison d’être
 *      inactif et l’affiche (`turso-next-step`) ;
 *   3. **le diagnostic reste lisible sans session** (lecture publique) ;
 *   4. **aucun jeton ne sort** dans un message d’erreur affiché.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'turso-v8015-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${join(ROOT, 'src/lib/tursoCore.ts')}';`);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--log-level=error',
  '--outfile=' + bundle,
]);
const core = await import(bundle);
const {
  parseTursoStatus,
  describeTursoStatus,
  redactTursoText,
  tursoInitGate,
  tursoCopyGate,
  shouldAutoInitTurso,
  mergeTursoStatus,
} = core;

const routeSource = read('api/data.mjs');
const screenSource = read('src/screens/OwnerHubScreen.tsx');

test('le serveur crée le schéma du Propriétaire sans aucun clic', () => {
  // La fonction existe, et elle est réservée au Propriétaire.
  assert.match(routeSource, /async function ensureSchema\(db, caller\)/);
  assert.match(
    routeSource,
    /async function ensureSchema\(db, caller\) \{\s*if \(!caller\.owner\) return false;/,
    'un élève ne doit jamais déclencher de DDL'
  );
  // Elle n’exécute que des créations idempotentes.
  assert.match(routeSource, /for \(const sql of DDL\) await db\.execute/);
  const ddl = routeSource.slice(routeSource.indexOf('const DDL = ['), routeSource.indexOf('/**\n * v80.14'));
  assert.match(ddl, /create table if not exists app_data/);
  assert.match(ddl, /create table if not exists app_meta/);
  assert.doesNotMatch(ddl, /drop |delete |truncate /i, 'le schéma ne détruit jamais rien');
  // Elle est appelée avant chaque action authentifiée.
  assert.match(
    routeSource,
    /await identify\(req\);[\s\S]{0,120}try \{\s*\/\/ v80\.15[\s\S]{0,220}await ensureSchema\(db, caller\);/,
    'la création doit précéder les actions status / put / list'
  );
  // La sonde publique ne doit pas continuer d’annoncer « non installé ».
  assert.match(routeSource, /probeCache = \{ at: 0, value: null \};/);
});

test('le message d’erreur renvoyé par la route est nettoyé', () => {
  const tail = routeSource.slice(routeSource.lastIndexOf('} catch (error) {'));
  assert.match(tail, /describeError\(error\)/);
  assert.doesNotMatch(tail, /error\.message\.slice\(0, 200\)/, 'plus de message brut non filtré');
});

test('les boutons Turso ne sont plus jamais désactivés en silence', () => {
  // Les motifs exacts du défaut v80.14 ne doivent plus exister.
  assert.doesNotMatch(
    screenSource,
    /disabled=\{tursoBusy \|\| !turso\?\.configured\}/,
    'le bouton « Initialiser » ne doit plus dépendre du diagnostic authentifié'
  );
  assert.doesNotMatch(
    screenSource,
    /disabled=\{tursoBusy \|\| !turso\?\.installed \|\| managedUsers\.length === 0\}/,
    'le bouton « Copier » ne doit plus être muet'
  );
  assert.match(screenSource, /data-testid="turso-next-step"/, 'la raison est affichée dans le panneau');
  assert.match(screenSource, /tursoInitGate\(turso\)/);
  assert.match(screenSource, /tursoCopyGate\(turso, managedUsers\.length\)/);
  // Le diagnostic public est lu, et le schéma est créé sans clic.
  assert.match(screenSource, /fetchTursoPublicStatus\(\)/);
  assert.match(screenSource, /shouldAutoInitTurso\(status\)/);
  assert.match(screenSource, /initTursoSchema\(\)/);
});

test('la porte du bouton « Initialiser » dit exactement pourquoi elle se ferme', () => {
  const pending = tursoInitGate(null);
  assert.equal(pending.enabled, false);
  assert.match(pending.reason, /Vérification/);

  const noSession = tursoInitGate(parseTursoStatus({ ok: false, error: 'unauthorized' }));
  assert.equal(noSession.enabled, false);
  assert.match(noSession.reason, /Connecte-toi au Cloud/);

  const notConfigured = tursoInitGate(
    parseTursoStatus({ ok: true, configured: false, missing: ['TURSO_AUTH_TOKEN'] })
  );
  assert.equal(notConfigured.enabled, false);
  assert.match(notConfigured.reason, /TURSO_AUTH_TOKEN/);

  const ready = tursoInitGate(
    parseTursoStatus({ ok: true, configured: true, installed: false, owner: true })
  );
  assert.equal(ready.enabled, true);
  assert.equal(ready.reason, null);

  const already = tursoInitGate(
    parseTursoStatus({ ok: true, configured: true, installed: true, owner: true })
  );
  assert.equal(already.enabled, false);
  assert.match(already.reason, /Copier les comptes dans Turso/);
});

test('la porte du bouton « Copier » nomme ce qui manque', () => {
  const noSession = tursoCopyGate(parseTursoStatus({ ok: false, error: 'unauthorized' }), 11);
  assert.equal(noSession.enabled, false);
  assert.match(noSession.reason, /Connecte-toi au Cloud/);

  const notInstalled = tursoCopyGate(
    parseTursoStatus({ ok: true, configured: true, installed: false, owner: true }),
    11
  );
  assert.equal(notInstalled.enabled, false);
  assert.match(notInstalled.reason, /se crée automatiquement/);

  const noAccounts = tursoCopyGate(
    parseTursoStatus({ ok: true, configured: true, installed: true, owner: true }),
    0
  );
  assert.equal(noAccounts.enabled, false);
  assert.match(noAccounts.reason, /Aucun compte/);

  const ready = tursoCopyGate(
    parseTursoStatus({ ok: true, configured: true, installed: true, owner: true, counts: { profile: 11 } }),
    11
  );
  assert.equal(ready.enabled, true);
  assert.equal(ready.reason, null);
});

test('la création automatique n’est décidée que pour le Propriétaire', () => {
  assert.equal(shouldAutoInitTurso(null), false);
  assert.equal(
    shouldAutoInitTurso(parseTursoStatus({ ok: true, configured: true, installed: false, owner: false })),
    false,
    'un élève ne doit jamais provoquer de DDL'
  );
  assert.equal(
    shouldAutoInitTurso(parseTursoStatus({ ok: true, configured: true, installed: true, owner: true })),
    false,
    'inutile de recréer un schéma existant'
  );
  assert.equal(
    shouldAutoInitTurso(parseTursoStatus({ ok: false, error: 'unauthorized', configured: true })),
    false,
    'sans session, on explique au lieu d’agir'
  );
  assert.equal(
    shouldAutoInitTurso(parseTursoStatus({ ok: true, configured: true, installed: false, owner: true })),
    true
  );
});

test('un diagnostic public complète un refus de session', () => {
  const pub = parseTursoStatus({
    ok: true,
    configured: true,
    has_url: true,
    has_token: true,
    url_host: 'nova-base.turso.io',
  });
  const auth = parseTursoStatus({ ok: false, error: 'unauthorized' });
  const merged = mergeTursoStatus(auth, pub);
  assert.equal(merged.ok, false);
  assert.equal(merged.error, 'unauthorized');
  assert.equal(merged.configured, true, 'la configuration connue ne doit pas être perdue');
  assert.equal(merged.hasToken, true);
  assert.equal(merged.urlHost, 'nova-base.turso.io');
  assert.match(describeTursoStatus(merged), /session Cloud doit être ouverte/);

  // Sans diagnostic public, on garde simplement le refus.
  assert.equal(mergeTursoStatus(auth, null), auth);
  // Un diagnostic authentifié valide prime toujours.
  const ok = parseTursoStatus({ ok: true, configured: true, installed: true, owner: true });
  assert.equal(mergeTursoStatus(ok, pub), ok);
});

test('aucun jeton ne peut sortir dans un message affiché', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.signature';
  assert.equal(redactTursoText(jwt), '[jeton]');
  assert.match(redactTursoText(`connexion libsql://base.turso.io?authToken=${jwt}`), /\[jeton\]/);
  assert.doesNotMatch(redactTursoText(`authToken=${jwt}`), /eyJhbGci/);

  const failed = parseTursoStatus({
    ok: false,
    error: 'turso_error',
    message: `SQLITE_ERROR near "${jwt}"`,
  });
  assert.match(describeTursoStatus(failed), /Turso a renvoyé une erreur/);
  assert.doesNotMatch(describeTursoStatus(failed), /eyJhbGci/, 'le message serveur est nettoyé avant affichage');
  assert.match(describeTursoStatus(failed), /\[jeton\]/);
});
