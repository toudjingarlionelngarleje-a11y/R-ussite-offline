/**
 * v80.33 — « Arranges ce problème, pourquoi le message s'affiche, trouve la cause
 * et élimines là sans supprimer les données sauvegardées. »
 *
 * Capture du 30 décembre 2026 (application installée, écran d'accueil) : deux
 * bandeaux rouges empilés, identiques —
 *
 *   « Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données
 *     restent sauvegardées sur cet appareil. »
 *
 * Mesure : cette phrase **n'existe plus dans le code depuis la v80.18** (elle ne
 * subsiste que dans les commentaires qui racontent le défaut). Elle ne peut donc
 * sortir que d'une version installée plus ancienne, ou d'un ancien paquet encore
 * en cache. Deux causes distinctes, deux réponses :
 *
 *   1. le message lui-même → verrou à l'entrée du système de bandeaux
 *      (`safeToastText`), qui remplace tout texte technique par une phrase calme ;
 *   2. la répétition → comparaison normalisée (`toastDedupeKey`) : deux échecs
 *      qui ne diffèrent que par le détail technique ne font qu'un bandeau ;
 *   3. le déclencheur → un échec **réseau** n'est plus une erreur
 *      (`classifySyncFailure`) et il est rejoué **une fois** (`withNetworkRetry`),
 *      parce qu'un téléphone qui sort de veille rate souvent le premier appel.
 *
 * Rien de tout cela ne touche aux données : la file de synchronisation n'est
 * jamais vidée par un échec, et aucun bandeau ne parle de perte.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import {
  classifySyncFailure,
  containsTechnicalDetail,
  isNetworkFailure,
  safeToastText,
  shouldRetrySyncNow,
  SYNC_FAILURE_MESSAGE,
  SYNC_OFFLINE_MESSAGE,
  TOAST_GUARD_MESSAGE,
  syncOutcomeMessage,
  toastDedupeKey,
  withNetworkRetry,
} from '../src/lib/syncFeedback.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

/** La phrase exacte de la capture, telle que l'élève l'a lue. */
const HISTORICAL_MESSAGE =
  'Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données restent sauvegardées sur cet appareil.';

test('le message de la capture ne peut plus atteindre l’écran', () => {
  const shown = safeToastText(HISTORICAL_MESSAGE);
  assert.equal(shown, TOAST_GUARD_MESSAGE);
  assert.ok(!containsTechnicalDetail(shown), 'la phrase de remplacement reste lisible par un élève');
  assert.match(shown, /données restent enregistrées sur cet appareil/, 'elle rassure sur les données');
});

test('toutes les variantes techniques sont masquées, les messages utiles passent', () => {
  const variants = [
    HISTORICAL_MESSAGE,
    'TypeError: Failed to fetch',
    'NetworkError when attempting to fetch resource.',
    'net::ERR_INTERNET_DISCONNECTED',
    'JWT expired',
    'PostgREST error 500',
    'new row violates row-level security policy',
    'Enregistré localement (erreur Cloud : Failed to fetch).',
  ];
  for (const variant of variants) {
    assert.equal(safeToastText(variant), TOAST_GUARD_MESSAGE, variant);
  }

  // Les messages normaux restent intacts, au caractère près.
  const useful = [
    'Connexion Internet rétablie.',
    'Synchronisation terminée : tout est à jour.',
    'Protection locale réinitialisée : verrouillage, bannissement et compteurs remis à zéro.',
    'Anti-flood actif : patiente 12s avant une nouvelle synchro.',
  ];
  for (const text of useful) {
    assert.equal(safeToastText(text), text);
  }
});

test('deux échecs qui ne diffèrent que par le détail technique ne font qu’un bandeau', () => {
  const first = safeToastText('Erreur de synchronisation Supabase : Failed to fetch');
  const second = safeToastText('Erreur de synchronisation Supabase : Erreur réseau Supabase');
  assert.equal(first, second, 'les deux textes deviennent la même phrase calme');
  assert.equal(
    toastDedupeKey(first),
    toastDedupeKey('  Action impossible pour le moment. Tes données restent enregistrées sur cet appareil : un nouvel essai se fera automatiquement!!!  '),
    'casse, espaces et ponctuation finale ne créent pas un second bandeau'
  );
});

test('un échec réseau n’est pas une erreur de l’application', () => {
  assert.equal(classifySyncFailure('Failed to fetch'), 'network');
  assert.equal(classifySyncFailure('Erreur réseau Supabase'), 'network');
  assert.equal(classifySyncFailure('NetworkError when attempting to fetch resource.'), 'network');
  assert.equal(classifySyncFailure(''), 'network', 'sans message : on suppose le réseau, pas la panne');
  assert.equal(classifySyncFailure(null), 'network');
  assert.equal(classifySyncFailure('permission denied for table user_profiles'), 'auth');
  assert.equal(classifySyncFailure('JWT expired'), 'auth');
  assert.equal(classifySyncFailure('duplicate key value violates unique constraint'), 'other');

  assert.equal(isNetworkFailure('Failed to fetch'), true);
  assert.equal(isNetworkFailure('duplicate key value violates unique constraint'), false);
});

test('la reprise réseau est unique, puis on laisse l’attente espacée faire son travail', () => {
  assert.equal(shouldRetrySyncNow('network', 0), true);
  assert.equal(shouldRetrySyncNow('network', 1), false);
  assert.equal(shouldRetrySyncNow('auth', 0), false);
  assert.equal(shouldRetrySyncNow('other', 0), false);
});

test('withNetworkRetry : un échec réseau est rejoué une seule fois, rien d’autre', async () => {
  // 1. réseau puis succès → deux appels, résultat réussi.
  let calls = 0;
  const recovered = await withNetworkRetry(async () => {
    calls += 1;
    return calls === 1 ? { ok: false, errorMessage: 'Failed to fetch' } : { ok: true };
  }, { delayMs: 0 });
  assert.equal(recovered.ok, true);
  assert.equal(calls, 2);

  // 2. réseau deux fois → deux appels, on rend le dernier échec tel quel.
  calls = 0;
  const stillDown = await withNetworkRetry(async () => {
    calls += 1;
    return { ok: false, errorMessage: 'NetworkError' };
  }, { delayMs: 0 });
  assert.equal(stillDown.ok, false);
  assert.equal(calls, 2, 'une seule reprise, pas une boucle');

  // 3. refus serveur → aucun rejeu à l'aveugle.
  calls = 0;
  const denied = await withNetworkRetry(async () => {
    calls += 1;
    return { ok: false, errorMessage: 'permission denied for table user_profiles' };
  }, { delayMs: 0 });
  assert.equal(denied.ok, false);
  assert.equal(calls, 1);

  // 4. succès direct → un seul appel.
  calls = 0;
  await withNetworkRetry(async () => {
    calls += 1;
    return { ok: true };
  }, { delayMs: 0 });
  assert.equal(calls, 1);
});

test('une synchronisation automatique reste muette, une demande reste calme', () => {
  assert.equal(syncOutcomeMessage({ trigger: 'auto', ok: false }), null);
  assert.equal(syncOutcomeMessage({ trigger: 'auto', ok: true }), null);
  assert.equal(syncOutcomeMessage({ trigger: 'manual', ok: false }), SYNC_FAILURE_MESSAGE);
  assert.equal(syncOutcomeMessage({ trigger: 'manual', ok: false, offline: true }), SYNC_OFFLINE_MESSAGE);
  for (const phrase of [SYNC_FAILURE_MESSAGE, SYNC_OFFLINE_MESSAGE]) {
    assert.ok(!containsTechnicalDetail(phrase), phrase);
    assert.match(phrase, /appareil/, 'chaque phrase dit que les données restent sur l’appareil');
  }
});

test('la phrase historique n’existe plus comme texte affichable dans le code', () => {
  const stripComments = (source) =>
    source
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/^\s*\/\/.*$/gm, ' ')
      .replace(/\s\/\/.*$/gm, ' ');

  const files = [
    'src/context/AppContext.tsx',
    'src/lib/syncFeedback.ts',
    'src/lib/supabaseSync.ts',
    'src/components/SyncBadge.tsx',
    'src/components/Layout.tsx',
    'public/sw.js',
    'public/boot.js',
  ];
  for (const file of files) {
    const code = stripComments(read(file));
    assert.ok(
      !/Erreur de synchronisation Supabase/i.test(code),
      `${file} ne contient plus cette phrase hors commentaire`
    );
    assert.ok(!/Erreur réseau Supabase/i.test(code), `${file} ne l’expose pas non plus en variante`);
  }
});

test('un échec de synchronisation ne vide jamais la file : les données restent sur l’appareil', () => {
  const context = read('src/context/AppContext.tsx');
  const failureBranch = context.slice(
    context.indexOf('const result = await syncStateWithSupabase(state, activeProfile);'),
    context.indexOf('setState((prev) => {', context.indexOf('const result = await syncStateWithSupabase(state, activeProfile);'))
  );
  assert.ok(failureBranch.length > 200, 'la branche d’échec est bien délimitée');
  assert.ok(!/syncQueue:\s*\[\]/.test(failureBranch), 'la file n’est pas effacée quand la synchronisation échoue');
  assert.match(failureBranch, /setSyncFailed\(kind !== 'network'\)/, 'un échec réseau ne passe pas la pastille en erreur');
  assert.match(failureBranch, /reportCloudIncident/, 'le détail technique part au diagnostic, pas à l’écran');
});

test('le garde-fou est bien branché à l’entrée du système de bandeaux', () => {
  const context = read('src/context/AppContext.tsx');
  const notify = context.slice(context.indexOf('const notify = useCallback('), context.indexOf('const dismissToast'));
  assert.match(notify, /safeToastText\(text\)/, 'tout texte passe par le filtre');
  assert.match(notify, /toastDedupeKey/, 'les doublons sont comparés sous forme normalisée');
  assert.match(notify, /prev\.filter\(\(t\) => toastDedupeKey\(t\.text\) !== key\)/, 'un bandeau identique déjà affiché est remplacé');
});
