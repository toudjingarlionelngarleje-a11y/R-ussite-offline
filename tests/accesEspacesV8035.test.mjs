/**
 * v80.35 — « Vérifier que les élèves n'ont pas accès aux espaces admin et
 * enseignant. »
 *
 * Constat de départ, vérifié dans le code : le routeur de `src/App.tsx`
 * rendait `teacher`, `admin` et `owner-hub` sans aucun contrôle, et le menu
 * proposait ces entrées à tous les comptes. Un élève pouvait ouvrir l'atelier
 * enseignant (créer et publier des questions), le tableau de bord
 * « Admin & Contrôle Qualité » et la console Propriétaire.
 *
 * Ces tests verrouillent la règle et son application : rôle arbitré une seule
 * fois (`mergePlan`), trois verrous (menu, routeur, écran), et aucune écriture
 * destructive.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import {
  accessChangeAnnouncement,
  canOpenScreen,
  capabilitiesFor,
  GATED_SCREENS,
  mergeAccountRole,
  mergePlan,
  normalizeAccountRole,
  roleFromCloudRow,
} from '../src/lib/accessRoles.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

/* ------------------------------------------------------------------ */
/* 1. La règle                                                         */
/* ------------------------------------------------------------------ */

test('un élève (rôle par défaut) n’ouvre ni l’espace enseignant, ni l’admin, ni la sécurité', () => {
  for (const role of [undefined, 'user']) {
    const access = capabilitiesFor({ role });
    assert.deepEqual(access, { teacherSpace: false, adminSpace: false, securityCenter: false }, String(role));
  }
  assert.equal(capabilitiesFor(null).teacherSpace, false);
  assert.equal(canOpenScreen('teacher', { role: 'user' }), false);
  assert.equal(canOpenScreen('admin', { role: 'user' }), false);
  assert.equal(canOpenScreen('security', { role: 'user' }), false);
  assert.equal(canOpenScreen('owner-hub', { role: 'user' }), false);
  // Les écrans de l'élève restent tous ouverts.
  for (const screen of ['dashboard', 'library', 'training', 'stats', 'favorites', 'storage', 'community']) {
    assert.equal(canOpenScreen(screen, { role: 'user' }), true, screen);
  }
});

test('un enseignant ouvre l’atelier enseignant et rien d’autre', () => {
  const access = capabilitiesFor({ role: 'teacher' });
  assert.equal(access.teacherSpace, true);
  assert.equal(access.adminSpace, false);
  assert.equal(access.securityCenter, false);
  assert.equal(canOpenScreen('teacher', { role: 'teacher' }), true);
  assert.equal(canOpenScreen('admin', { role: 'teacher' }), false);
  assert.equal(canOpenScreen('security', { role: 'teacher' }), false);
});

test('un administrateur ouvre les espaces administratifs, mais plus la sécurité (v80.36)', () => {
  assert.deepEqual(capabilitiesFor({ role: 'admin' }), {
    teacherSpace: true,
    adminSpace: true,
    securityCenter: false,
  });
  assert.equal(canOpenScreen('security', { role: 'admin' }), false, '« Pare-feu & Antivirus » est au Propriétaire');
  assert.equal(canOpenScreen('owner-hub', { role: 'admin' }), false, 'la console reste au Propriétaire');
  // Propriétaire reconnu par son identité, même si la fiche locale dit « user ».
  const owner = capabilitiesFor({ role: 'user' }, true);
  assert.equal(owner.adminSpace, true);
  assert.equal(canOpenScreen('owner-hub', { role: 'user' }, true), true);
  assert.equal(canOpenScreen('owner-hub', { role: 'owner' }), true);
});

/* ------------------------------------------------------------------ */
/* 2. Le rôle ne peut pas être forgé                                   */
/* ------------------------------------------------------------------ */

test('la fiche Cloud ne peut jamais accorder « owner »', () => {
  assert.equal(roleFromCloudRow({ role: 'owner' }), null);
  assert.equal(roleFromCloudRow({ role: 'ADMIN' }), 'admin', 'casse tolérée, valeur connue');
  assert.equal(roleFromCloudRow({ role: 'super-admin' }), 'user', 'valeur inconnue ramenée à élève');
  assert.equal(roleFromCloudRow({}), null);
  assert.equal(roleFromCloudRow(null), null);
  assert.equal(normalizeAccountRole('  Teacher '), 'teacher');
});

test('le rôle suit la même priorité que le plan (Cloud plus récent gagne)', () => {
  const granted = mergeAccountRole({
    localRole: 'user',
    cloud: { role: 'teacher', updated_at: '2026-12-30T10:00:00.000Z' },
    isOwner: false,
    cloudIsNewer: true,
  });
  assert.deepEqual(granted, { role: 'teacher', adoptedFromCloud: true });

  const ignored = mergeAccountRole({
    localRole: 'admin',
    cloud: { role: 'user', updated_at: '2026-12-29T10:00:00.000Z' },
    isOwner: false,
    cloudIsNewer: false,
  });
  assert.deepEqual(ignored, { role: 'admin', adoptedFromCloud: false }, 'une fiche ancienne ne rétrograde pas');

  const owner = mergeAccountRole({
    localRole: 'user',
    cloud: { role: 'admin' },
    isOwner: true,
    cloudIsNewer: true,
  });
  assert.deepEqual(owner, { role: 'owner', adoptedFromCloud: false });
});

test('mergePlan expose le rôle arbitré en même temps que le plan', () => {
  const merged = mergePlan({
    local: { plan: 'gratuit', role: 'user', planChangedAt: '2026-12-29T09:00:00.000Z' },
    cloud: { plan: 'gratuit', role: 'teacher', updated_at: '2026-12-30T09:00:00.000Z' },
    isOwner: false,
  });
  assert.equal(merged.cloudIsNewer, true);
  assert.equal(merged.role, 'teacher');
  assert.equal(merged.roleAdoptedFromCloud, true);
  assert.equal(merged.adoptedFromCloud, false, 'le plan lui-même n’a pas changé');
});

/* ------------------------------------------------------------------ */
/* 3. L'annonce faite à l'élève                                        */
/* ------------------------------------------------------------------ */

test('ouvrir ou refermer un espace s’annonce calmement, une seule fois', () => {
  const opened = accessChangeAnnouncement('user', 'teacher');
  assert.equal(opened?.tone, 'success');
  assert.match(opened?.text ?? '', /espace enseignant est maintenant ouvert/);
  const admin = accessChangeAnnouncement('teacher', 'admin');
  assert.match(admin?.text ?? '', /Administrateur & Qualité/);
  const closed = accessChangeAnnouncement('admin', 'user');
  assert.equal(closed?.tone, 'info');
  assert.match(closed?.text ?? '', /restent intacts/);
  assert.equal(accessChangeAnnouncement('teacher', 'teacher'), null);
  assert.equal(accessChangeAnnouncement('user', 'owner'), null, 'aucune annonce pour le Propriétaire');
});

/* ------------------------------------------------------------------ */
/* 4. Les trois verrous dans l'application                             */
/* ------------------------------------------------------------------ */

test('le routeur refuse les écrans réservés avant de les rendre', () => {
  const app = read('src/App.tsx');
  assert.match(app, /import \{ StaffGate \} from '\.\/components\/StaffGate'/);
  assert.match(app, /ROLE_GATED_SCREENS\.includes\(screen\) && !canOpenScreen\(screen, activeProfile, isOwner\)/);
  assert.match(app, /if \(roleBlocked\) return <StaffGate screen=\{screen\} \/>;/, 'refus avant le rendu');
  // Les quatre écrans sensibles sont bien dans la liste gardée.
  const gated = GATED_SCREENS.map((entry) => entry.screen).sort();
  assert.deepEqual(gated, ['admin', 'owner-hub', 'security', 'teacher']);
});

test('les écrans enseignant et admin refusent aussi en direct', () => {
  const teacher = read('src/screens/TeacherScreen.tsx');
  assert.match(teacher, /const canTeach = capabilitiesFor\(activeProfile, isOwner\)\.teacherSpace/);
  assert.match(teacher, /if \(!canTeach\) return <StaffGate screen="teacher" \/>;/);
  const community = read('src/screens/CommunityAdminScreen.tsx');
  assert.match(community, /if \(screen === 'admin' && !capabilitiesFor\(activeProfile, isOwner\)\.adminSpace\)/);
  assert.match(community, /return <StaffGate screen="admin" \/>;/);
  // La carte de refus ne montre aucun contenu réservé et ne casse rien.
  const gate = read('src/components/StaffGate.tsx');
  assert.match(gate, /accès réservé/);
  assert.match(gate, /data-testid="staff-gate"/);
  assert.match(gate, /navigate\('dashboard'\)/);
  assert.doesNotMatch(gate, /delete|remove|clear/i, 'aucune action destructive');
});

test('le menu ne propose que ce que le rôle autorise, et plus de « Pare-feu » à l’élève', () => {
  const layout = read('src/components/Layout.tsx');
  assert.match(layout, /const access = capabilitiesFor\(activeProfile, isOwner\);/);
  assert.match(layout, /if \(access\.teacherSpace\) staffItems\.push\(\{ id: 'teacher'/);
  assert.match(layout, /if \(access\.adminSpace\) staffItems\.push\(\{ id: 'admin'/);
  assert.match(layout, /if \(access\.securityCenter\) \{/);
  // Le bloc « Pare-feu & Antivirus » n'est plus dans la liste commune.
  assert.doesNotMatch(layout, /label: 'Pare-feu & Antivirus'/);
  // Le bouton « Bouclier » du bandeau est conditionné par la capacité.
  assert.match(layout, /\{access\.securityCenter && \(/);
  // Le groupe réservé n'apparaît que s'il a des entrées.
  assert.match(layout, /staffItems\.length > 0/);
});

test('les doublons du menu ont disparu (une seule entrée par écran)', () => {
  const layout = read('src/components/Layout.tsx');
  const nav = layout.slice(layout.indexOf('const navGroups: NavGroup[] = ['), layout.indexOf('const handleNav'));
  const ids = [...nav.matchAll(/\{ id: '([a-z-]+)'/g)].map((m) => m[1]);
  const unique = new Set(ids);
  assert.equal(unique.size, ids.length, 'deux entrées ne peuvent plus viser le même écran : ' + ids.join(', '));
  // Favoris + Notes → une entrée ; Stockage + Synchronisation → une entrée.
  assert.ok(ids.includes('favorites'));
  assert.ok(!ids.includes('notes'), 'les notes sont un onglet de « Favoris & Notes »');
  assert.ok(ids.includes('storage'));
  assert.ok(!ids.includes('sync'), 'la synchronisation est un onglet de « Stockage & synchronisation »');
  assert.match(nav, /label: 'Favoris & Notes'/);
  assert.match(nav, /label: 'Stockage & synchronisation'/);
});
