# v80.27 — Chaque nouveau compte sauvegardé automatiquement sur Supabase **et** Turso

## La demande

> « Chaque nouveau compte créé par un utilisateur doit être sauvegardé
> automatiquement sur Supabase et Turso. »

## Ce qui se passait vraiment (mesuré dans le code avant de toucher quoi que ce soit)

| Base | À l’inscription, avant la v80.27 |
| --- | --- |
| **Supabase** | Écriture **automatique** : identité Cloud (`createCloudAccount` → `signUp`), fiche (`registerProfileToCloudWithRetry`), puis **relecture de vérification** (`verifyProfileInCloud`). Un échec part dans la file (`register_cloud_pending`) et repart tout seul. |
| **Turso** | Écriture **uniquement manuelle** : le seul appel de production à `pushProfilesToTurso` se trouvait dans le panneau Propriétaire (`OwnerHubScreen`, bouton « Copier vers Turso »). |

Autrement dit, un élève qui s’inscrivait lui-même n’arrivait **jamais** dans
Turso tant que le Propriétaire n’avait pas touché ce bouton. C’était l’écart
exact à combler.

Une contrainte technique commandait la solution : la route `/api/data` exige un
**jeton de session Supabase** (le jeton Turso, lui, reste côté serveur). On ne
peut donc pas écrire dans Turso « avant » la session. La séquence retenue est
celle qui existe déjà : **identité → fiche Supabase → vérification → Turso**.

## Ce qui a changé

### 1. Un miroir dédié (`src/lib/tursoAccounts.ts`)

- `profileToTursoAccountItem(profile, streakDays)` : fiche locale → document
  Turso (`kind: 'profile'`, `id`, `email`, `updated_at`, charge utile complète :
  nom, rôle, plan, série, date de création). `owner_uid` reste `null` : c’est le
  serveur qui décide à qui appartient la ligne, jamais le corps de la requête.
- `profileTursoSignature(profile, streakDays)` : empreinte du compte. Identique =
  inutile de renvoyer ; différente (nom, rôle, plan, série) = le compte repart.
- `mirrorProfilesToTurso(profiles)` : envoi par lots de **200** documents au
  maximum (le serveur accepte 2000 par appel) ; un lot en échec est signalé, pas
  masqué.
- Aucun profil sans identifiant ni adresse n’est envoyé.

### 2. Un registre qui sait où en est chaque compte (`src/lib/cloudAccountLedger.ts`)

Chaque entrée du registre local (qui suivait déjà l’état Supabase) porte
désormais un état **Turso** : `pending` / `saved` / `error`, nombre d’essais,
empreinte du dernier envoi réussi, date du dernier succès, message d’erreur et
**date du prochain essai**.

Fonctions ajoutées : `markTursoAttempt`, `markTursoSaved`, `markTursoFailure`,
`selectAccountsToMirrorToTurso` (sélection avec délai progressif, `force` pour
ignorer le délai) et `sanitizeTursoState` (une entrée abîmée ne fait pas planter
le registre).

### 3. L’inscription appelle le miroir (`src/context/AppContext.tsx`)

```ts
// … après createCloudAccount + registerProfileToCloudWithRetry + verifyProfileInCloud
const mirrored = await mirrorAccountsToTurso(
  [{ ...newProfile, id: verification.id ?? newProfile.id }],
  { force: true }
);
```

- **après** la confirmation Supabase (jamais avant : la ligne Turso porte
  l’identité du compte) ;
- en **arrière-plan** : le bouton « Créer mon compte » n’attend pas Turso ;
- `force: true` : un compte neuf part immédiatement, sans délai d’attente ;
- message honnête : « enregistré et vérifié dans le Cloud **et dans Turso** »
  seulement si l’écriture a réussi, sinon « copie Turso reprise
  automatiquement ».

Un compte créé hors ligne (ou pendant une coupure) entre simplement dans le
registre sans état Turso : il sera sélectionné au premier retour du réseau.

### 4. Deux autres déclencheurs, pour que rien ne reste en arrière

- `saveAllAccountsToCloud` (appelée au démarrage, au retour du réseau, au retour
  sur l’application, toutes les 60 s, et par le bouton « Enregistrer tous les
  comptes ») alimente **aussi** Turso — y compris quand Supabase est déjà à jour,
  cas où elle s’arrêtait auparavant avant même de regarder Turso.
- La signature de reprise automatique considère désormais un compte **absent de
  Turso** comme « à sauvegarder » : la reprise de 1,5 s s’applique aux deux bases.

Conséquence : les comptes créés par les versions précédentes, y compris ceux
créés sans connexion, sont recopiés dans Turso sans aucune action.

### 5. Une interface qui le montre (`src/screens/StorageSyncScreen.tsx`)

- pastille d’en-tête « **Turso : n / total** » ;
- sous chaque compte : « **Turso ✓** — date », « Turso : en attente » ou
  « Turso : reprise automatique » ;
- le texte de sauvegarde automatique explique la recopie Turso et l’absence de
  doublon possible.

## Pourquoi aucun doublon n’est possible

La route serveur écrit avec :

```sql
insert into app_data (owner_uid, kind, id, email, payload, updated_at)
values (?, ?, ?, ?, ?, ?)
on conflict (kind, id) do update set …
```

`id` est l’identifiant du compte : rejouer l’envoi **met la même ligne à jour**.
Une reprise après coupure réseau, un envoi simultané depuis deux écrans ou deux
passages de la boucle de sauvegarde ne peuvent donc pas créer de second profil.
Le verrou `tursoMirrorInFlightRef` évite simplement deux envois concurrents.

## Ce que ces tests verrouillent (`tests/tursoComptesV8027.test.mjs`, 16 tests)

1. le document Turso contient la fiche complète, sans valeur inventée ;
2. le plan et le rôle sont conservés (aucune promotion implicite) ;
3. l’empreinte est stable et ne change que si le compte change ;
4. un profil sans identifiant ou sans adresse n’est jamais envoyé ;
5. sans session Cloud, l’envoi échoue **proprement** (aucun plantage) ;
6. les lots respectent la limite du serveur ;
7. les codes techniques deviennent des phrases lisibles ;
8. jamais copié → sélectionné ; copié → plus rien ;
9. compte modifié → repart ; 10. échec → délai respecté, `force` l’ignore ;
11. l’état Turso survit au redémarrage ; 12. le rapport compte les copies ;
13. l’inscription écrit dans Turso **après** la confirmation Supabase et
    **sans** passer par le panneau Propriétaire ;
14. la sauvegarde de tous les comptes alimente les deux bases ;
15. la reprise automatique considère un compte absent de Turso ;
16. l’écran de synchronisation affiche l’état Turso.

## Contrôles

- `npm test` : **435 tests, 430 réussis, 5 ignorés, 0 échec** ;
- `npx tsc -b` : **0 erreur** ;
- `npm run build` : bundle produit, **101 fichiers précachés** ;
- `node scripts/data-manifest.mjs --check` : « manifeste à jour » ;
- `node scripts/verify-apk.mjs` : « ✅ APK conforme ».

Aucun contenu n’a été retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 9 570 annales, 115 examens.

## APK

- `versionCode 135` / `versionName 80.27` — **3 762 599 octets**,
- SHA-256 `b0326d08a26b4b9c259206e9fcca0fdeb1ad4815ce2403afe33a9415d92930cc`,
- signature **v2 + v3**, même certificat que les versions précédentes : la mise à
  jour s’installe **par-dessus** la v80.26 sans réinstallation,
- cache `secure-v135-1`.

## Reste à faire (plan v81, inchangé)

Construction du catalogue matière par matière (`ensureSubject`), décrite dans
`docs/DEMARRAGE-v80.23.md`.
