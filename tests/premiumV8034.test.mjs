/**
 * v80.34 — « Lorsque je l'offre à quelqu'un le plan doit passer de gratuit à
 * premium. Et si il achète aussi je dois recevoir une notification. »
 *
 * Deux défauts distincts, mesurés dans le code :
 *
 * 1. **L'offre ne tenait pas.** `owner_update_user` écrivait bien
 *    `plan = 'premium'` dans Supabase, mais l'appareil de l'élève poussait son
 *    profil local **complet** à la synchronisation suivante — `plan = 'gratuit'`
 *    compris — et la fiche redevenait gratuite. En plus, la table du Propriétaire
 *    lisait Turso (un miroir) avant Supabase : la ligne affichait l'ancien plan.
 *
 * 2. **L'achat ne prévenait personne.** Le Propriétaire ne relisait les demandes
 *    de paiement qu'au démarrage ou au retour du réseau : un élève qui payait
 *    pendant que l'application était ouverte ne produisait aucune alerte.
 *
 * Ce fichier verrouille les deux corrections : arbitrage du plan
 * (`mergePlan`), adoption côté élève, priorité à la fiche Supabase dans la
 * console, et veille des demandes de paiement côté Propriétaire.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import {
  applyAdoptedPlan,
  cloudPlanStamp,
  mergePlan,
  planChangeAnnouncement,
  planFromCloudRow,
} from '../src/lib/accessRoles.ts'; // v80.35 — plan et rôle partagent un seul module autonome
import { buildOwnerPaymentNotifications } from '../src/lib/notifications.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

const LOCAL_GRATUIT = { plan: 'gratuit', premiumUntil: null, premiumPlan: null, premiumSince: null };
const LOCAL_PREMIUM = {
  plan: 'premium',
  premiumUntil: '2027-01-31T00:00:00.000Z',
  premiumPlan: 'mois',
  premiumSince: '2026-12-31T00:00:00.000Z',
};

test('le Premium offert par le Propriétaire est adopté (le plan passe de gratuit à premium)', () => {
  const merged = mergePlan({
    local: LOCAL_GRATUIT,
    cloud: {
      plan: 'premium',
      premium_until: '2027-02-28T00:00:00.000Z',
      premium_plan: 'mois',
      premium_since: '2026-12-30T10:00:00.000Z',
      updated_at: '2026-12-30T10:00:00.000Z',
    },
    isOwner: false,
  });
  assert.equal(merged.plan, 'premium');
  assert.equal(merged.source, 'cloud');
  assert.equal(merged.adoptedFromCloud, true);
  assert.equal(merged.premiumUntil, '2027-02-28T00:00:00.000Z');
  assert.equal(merged.premiumPlan, 'mois');
  assert.equal(merged.stamp, '2026-12-30T10:00:00.000Z');
});

test('une fiche Cloud inchangée ne déclenche aucune adoption', () => {
  const merged = mergePlan({
    local: { ...LOCAL_GRATUIT, planChangedAt: '2026-12-30T09:00:00.000Z' },
    cloud: { plan: 'gratuit', updated_at: '2026-12-29T09:00:00.000Z' },
    isOwner: false,
  });
  assert.equal(merged.plan, 'gratuit');
  assert.equal(merged.adoptedFromCloud, false);
  assert.equal(merged.source, 'local');
});

test('une activation locale plus récente n’est pas écrasée par une fiche ancienne', () => {
  // Paiement déclaré hors connexion à 12:00 ; la fiche Cloud n’a pas bougé depuis 09:00.
  const merged = mergePlan({
    local: { ...LOCAL_PREMIUM, planChangedAt: '2026-12-30T12:00:00.000Z' },
    cloud: { plan: 'gratuit', updated_at: '2026-12-30T09:00:00.000Z' },
    isOwner: false,
  });
  assert.equal(merged.plan, 'premium');
  assert.equal(merged.source, 'local');
  assert.equal(merged.adoptedFromCloud, false);
  assert.equal(merged.premiumUntil, LOCAL_PREMIUM.premiumUntil);
});

test('le retour au gratuit décidé par le Propriétaire est respecté', () => {
  const merged = mergePlan({
    local: { ...LOCAL_PREMIUM, planChangedAt: '2026-12-29T12:00:00.000Z' },
    cloud: { plan: 'gratuit', updated_at: '2026-12-31T08:00:00.000Z' },
    isOwner: false,
  });
  assert.equal(merged.plan, 'gratuit');
  assert.equal(merged.source, 'cloud');
  assert.equal(merged.adoptedFromCloud, true);
});

test('le compte Propriétaire reste Premium quoi qu’annonce la fiche', () => {
  const merged = mergePlan({
    local: LOCAL_GRATUIT,
    cloud: { plan: 'gratuit', updated_at: '2026-12-31T08:00:00.000Z' },
    isOwner: true,
  });
  assert.equal(merged.plan, 'premium');
  assert.equal(merged.source, 'owner');
  assert.equal(merged.adoptedFromCloud, false);
});

test('sans fiche Cloud, l’appareil garde son plan', () => {
  const merged = mergePlan({ local: LOCAL_PREMIUM, cloud: null, isOwner: false });
  assert.equal(merged.plan, 'premium');
  assert.equal(merged.source, 'local');
  assert.equal(merged.stamp, null);
});

test('la date de référence du Cloud est `updated_at`, `created_at` en secours', () => {
  assert.equal(cloudPlanStamp({ updated_at: '2026-12-30T10:00:00.000Z' }), '2026-12-30T10:00:00.000Z');
  assert.equal(cloudPlanStamp({ created_at: '2026-01-01T00:00:00.000Z' }), '2026-01-01T00:00:00.000Z');
  assert.equal(cloudPlanStamp(null), null);
  assert.deepEqual(planFromCloudRow({ plan: 'premium' }).plan, 'premium');
  assert.equal(planFromCloudRow(null).plan, 'gratuit');
});

test('l’élève est prévenu en une phrase calme, dans les deux sens', () => {
  const up = planChangeAnnouncement('gratuit', 'premium', '2027-02-28T00:00:00.000Z');
  assert.equal(up?.tone, 'success');
  assert.match(up?.text ?? '', /activé/);
  assert.match(up?.text ?? '', /Jusqu’au/);
  const down = planChangeAnnouncement('premium', 'gratuit');
  assert.equal(down?.tone, 'info');
  assert.match(down?.text ?? '', /plan gratuit reste complet/);
  assert.equal(planChangeAnnouncement('premium', 'premium'), null);
});

test('adopter le plan du Cloud réécrit aussi la date de référence locale', () => {
  const profile = {
    id: 'p-1',
    email: 'eleve@example.com',
    name: 'Élève',
    plan: 'gratuit',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const merged = mergePlan({
    local: profile,
    cloud: { plan: 'premium', premium_until: '2027-02-28T00:00:00.000Z', premium_plan: 'mois', updated_at: '2026-12-30T10:00:00.000Z' },
    isOwner: false,
  });
  const adopted = applyAdoptedPlan(profile, merged);
  assert.equal(adopted.plan, 'premium');
  assert.equal(adopted.premiumUntil, '2027-02-28T00:00:00.000Z');
  assert.equal(adopted.planChangedAt, '2026-12-30T10:00:00.000Z');
});

test('le profil poussé au Cloud ne peut plus effacer un Premium offert', () => {
  const sync = read('src/lib/supabaseSync.ts');
  // L'ancienne ligne qui écrasait le plan du Cloud a disparu…
  assert.ok(
    !/plan: ownerFlag \? 'premium' : normalizedProfile\.plan/.test(sync),
    'le plan local n’est plus envoyé tel quel'
  );
  // …et le plan envoyé vient de `mergePlan`.
  assert.match(sync, /function planRowFields\(/);
  assert.match(sync, /const merged = mergePlan\(\{ local: profile, cloud: existingCloudRow, isOwner: ownerFlag \}\)/);
  // Les champs Premium de la fiche existante sont réellement lus.
  for (const column of ['premium_until', 'premium_plan', 'premium_since']) {
    assert.ok(sync.includes(column), `${column} lu dans la fiche Cloud`);
  }
  // La synchronisation renvoie le plan adopté et l'application l'applique.
  assert.match(sync, /pulledPlan/);
  const context = read('src/context/AppContext.tsx');
  assert.match(context, /result\.pulledPlan\?\.adoptedFromCloud/);
  assert.match(context, /applyAdoptedPlan/);
  assert.match(context, /planChangeAnnouncement/);
});

test('la console Propriétaire affiche la fiche Supabase avant le miroir Turso', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  const consoleFirst = screen.indexOf('consoleRows.length > 0');
  const tursoFirst = screen.indexOf('tursoRows.length > 0');
  assert.ok(consoleFirst > 0 && tursoFirst > 0);
  assert.ok(consoleFirst < tursoFirst, 'Supabase fait foi, Turso n’est qu’un secours');
});

test('offrir Premium annonce le passage gratuit → premium et relit la liste', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  const handler = screen.slice(
    screen.indexOf('const handleUpdateCloudUser'),
    screen.indexOf('const handleDeleteCloudContent')
  );
  assert.match(handler, /Premium offert à \$\{name\} : son plan passe de gratuit à premium/);
  assert.match(handler, /setConsoleResult\(res\)/, 'la réponse du serveur remplace l’affichage');
  assert.match(handler, /void refreshOwnerUsers\(\)/, 'la liste est relue après le changement');
});

test('un achat déclenche une notification pour le Propriétaire', () => {
  const alerts = buildOwnerPaymentNotifications([
    {
      id: 'pay-1',
      profileId: 'p-1',
      profileName: 'Amina',
      email: 'amina@example.com',
      planId: 'mois',
      amountFcfa: 6000,
      method: 'airtel_money',
      senderNumber: '60000000',
      reference: 'TX-778',
      status: 'en_attente',
      createdAt: '2026-12-30T11:00:00.000Z',
    },
  ]);
  assert.equal(alerts.length, 1);
  const alert = alerts[0];
  assert.equal(alert.audience, 'owner');
  assert.equal(alert.kind, 'owner-payment-request');
  assert.equal(alert.amountFcfa, 6000);
  assert.match(alert.title, /Nouvelle demande Premium/);
  assert.match(alert.body, /Amina/);
  assert.match(alert.body, /TX-778/);
  assert.equal(alert.action?.screen, 'owner-hub');
});

test('le Propriétaire relit les demandes tant que l’application est ouverte', () => {
  const context = read('src/context/AppContext.tsx');
  const watch = context.slice(
    context.indexOf('const paymentWatchRef'),
    context.indexOf('const createPaymentOrder')
  );
  assert.ok(watch.length > 200, 'la veille est présente');
  assert.match(watch, /if \(!hydrated \|\| !isOwner \|\| !isOnline \|\| !isSupabaseConfigured\) return undefined/);
  assert.match(watch, /window\.setInterval\(pull, 60_000\)/, 'relecture toutes les 60 s');
  assert.match(watch, /addEventListener\('focus', pull\)/, 'et au retour sur l’onglet');
  assert.match(watch, /visibilitychange/);
  // La notification elle-même existait déjà : elle est construite depuis les demandes.
  assert.match(context, /buildOwnerPaymentNotifications\(state\.paymentOrders \?\? \[\]\)/);
});
