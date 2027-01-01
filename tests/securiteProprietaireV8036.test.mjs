/**
 * v80.36 — « La section Antivirus et Pare-feu ne doit être visible que dans le
 * compte propriétaire. »
 *
 * Vérifié ici sur trois plans : la règle (capacités), la porte du routeur et
 * les trois endroits où la section pouvait apparaître à l'écran — l'entrée de
 * menu, le bouton « Bouclier » du bandeau et l'encart de l'écran
 * « Confidentialité & Accès ».
 *
 * La protection, elle, n'est pas retirée : le pare-feu WAF et l'antivirus
 * continuent de tourner pour tous les comptes. C'est la console qui est fermée.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  capabilitiesFor,
  canOpenScreen,
  GATED_SCREENS,
  normalizeAccountRole,
} from '../src/lib/accessRoles.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

/* ------------------------------------------------------------------ */
/* 1. La règle : la sécurité est au Propriétaire, à personne d'autre    */
/* ------------------------------------------------------------------ */

test('seul le Propriétaire a la capacité « centre de sécurité »', () => {
  // Propriétaire par son rôle…
  assert.equal(capabilitiesFor({ role: 'owner' }).securityCenter, true);
  // …et par son identité, même si la fiche locale dit « user ».
  assert.equal(capabilitiesFor({ role: 'user' }, true).securityCenter, true);
  assert.equal(capabilitiesFor({ role: 'admin' }, true).securityCenter, true);
});

test('aucun autre rôle n’ouvre « Pare-feu & Antivirus » — y compris l’administrateur', () => {
  for (const role of ['owner', 'admin', 'teacher', 'user']) {
    const expected = role === 'owner';
    assert.equal(
      capabilitiesFor({ role }).securityCenter,
      expected,
      `rôle ${role}`
    );
    assert.equal(
      canOpenScreen('security', { role }),
      expected,
      `routeur, rôle ${role}`
    );
  }
  // Sans profil du tout (session fermée) : fermé aussi.
  assert.equal(capabilitiesFor(null).securityCenter, false);
  assert.equal(canOpenScreen('security', null), false);
});

test('l’administrateur garde les espaces administratifs et enseignant', () => {
  const access = capabilitiesFor({ role: 'admin' });
  assert.equal(access.teacherSpace, true);
  assert.equal(access.adminSpace, true);
  assert.equal(access.securityCenter, false);
  assert.equal(canOpenScreen('teacher', { role: 'admin' }), true);
  assert.equal(canOpenScreen('admin', { role: 'admin' }), true);
  assert.equal(canOpenScreen('owner-hub', { role: 'admin' }), false);
});

test('l’écran de sécurité est déclaré « réservé » avec le bon libellé', () => {
  const rule = GATED_SCREENS.find((entry) => entry.screen === 'security');
  assert.ok(rule, 'l’écran sécurité reste gardé');
  assert.equal(rule.requires, 'securityCenter');
  assert.match(rule.label, /Pare-feu & Antivirus/);
  // Une valeur inconnue ne fabrique jamais un propriétaire.
  assert.equal(normalizeAccountRole('owner '), 'owner', 'le rôle exact est reconnu');
  assert.equal(normalizeAccountRole('super-owner'), 'user');
});

/* ------------------------------------------------------------------ */
/* 2. À l'écran : plus d'entrée, plus de bouton, plus d'encart          */
/* ------------------------------------------------------------------ */

test('le menu et le bandeau ne montrent la sécurité que dans le compte Propriétaire', () => {
  const layout = read('src/components/Layout.tsx');
  // La capacité pilote l'entrée de menu…
  assert.match(layout, /if \(access\.securityCenter\) \{/);
  // …et le bouton « Bouclier » du bandeau.
  assert.match(layout, /\{access\.securityCenter && \(/);
  // Rien n'est ajouté en dur : aucune entrée de menu inconditionnelle.
  assert.doesNotMatch(layout, /label: 'Pare-feu & Antivirus'/);
});

test('l’encart « Pare-feu & Antivirus » de « Confidentialité & Accès » est réservé', () => {
  const privacy = read('src/screens/PrivacySettingsScreen.tsx');
  assert.match(
    privacy,
    /const canOpenSecurity = capabilitiesFor\(activeProfile, isOwner\)\.securityCenter;/
  );
  assert.match(privacy, /\{canOpenSecurity && \(/);
  // Les réglages de confidentialité, eux, ne disparaissent pas.
  assert.match(privacy, /Confidentialité, Sécurité & Accessibilité/);
  assert.match(privacy, /exportUserData/);
  assert.doesNotMatch(privacy, /onClick=\{\(\) => navigate\('security'\)\}[\s\S]{0,40}\/>\s*\)\}/);
});

test('la protection continue pour tout le monde : seule la console est fermée', () => {
  // Le catalogue de sécurité et le pare-feu ne sont pas conditionnés par le rôle.
  const firewall = read('src/lib/securityFirewall.ts');
  assert.match(firewall, /FIREWALL_SYSTEMS/);
  assert.match(firewall, /SECURITY_SYSTEMS_CATALOG/);
  const context = read('src/context/AppContext.tsx');
  assert.doesNotMatch(context, /securityCenter/, 'la protection ne dépend pas de la capacité');
});

test('aucune donnée n’est touchée par ce verrou', () => {
  const privacy = read('src/screens/PrivacySettingsScreen.tsx');
  // Le verrou n'ajoute aucune suppression : les actions existantes restent.
  assert.match(privacy, /exportUserData/);
  assert.match(privacy, /keepSignedIn/);
  const roles = read('src/lib/accessRoles.ts');
  assert.doesNotMatch(roles, /localStorage|indexedDB|deleteDatabase/);
});
