# v80.28 — Un nouveau compte atteint vraiment Supabase, même après une coupure

## La demande

> « Chaque nouveau compte doit être sauvegardé automatiquement sur Supabase. »

## Ce qui marchait… et ce qui ne marchait pas

La v80.26 garantissait déjà l’écriture Supabase **à l’inscription** :

```
createCloudAccount  →  registerProfileToCloudWithRetry  →  verifyProfileInCloud
   (identité)              (fiche)                            (relecture)
```

…avec mise en file (`register_cloud_pending`) en cas d’échec. La v80.27 a
ajouté le miroir Turso. Restait un trou, mesuré dans le code :

> **`createCloudAccount` — la création de l’identité Supabase — n’était appelée
> qu’à l’instant de l’inscription.**

Or la base refuse une fiche dont le propriétaire n’est pas l’utilisateur
connecté :

```sql
create policy user_profiles_own_insert on public.user_profiles
  for insert to authenticated with check (owner_uid = auth.uid());
```

Conséquence exacte : un compte créé **hors connexion** (ou pendant que Supabase
ne répondait pas) n’avait **aucune identité Cloud**. La reprise automatique
réessayait ensuite d’écrire la fiche, que la RLS refusait à chaque fois — pour
toujours. Le compte restait sur l’appareil, alors que l’écran promettait
« enregistrement automatique dès le retour d’Internet ».

Il manquait une seule chose pour finir la chaîne : **le mot de passe**. Il n’est
ni récupérable (seule une empreinte PBKDF2 est conservée) ni redemandable sans
interrompre l’élève.

## La solution : un registre volatil + la chaîne complète rejouée

### 1. `src/lib/registrationResume.ts` (nouveau)

Une `Map` JavaScript — donc **mémoire vive uniquement** — qui retient
`{ email, password, profileId, name, createdAt, attempts, lastAttemptAt, lastError }` :

| Règle | Pourquoi |
| --- | --- |
| aucune API de stockage (`localStorage`, `sessionStorage`, IndexedDB, cookie) | le mot de passe ne doit jamais toucher le disque |
| une entrée par adresse normalisée (mise à jour, jamais doublon) | un élève qui retente son inscription ne crée pas deux entrées |
| 8 entrées au maximum | un appareil partagé au lycée |
| entrée effacée dès confirmation (`forgetRegistration`) | le mot de passe ne survit pas au succès |
| entrée effacée si le mot de passe est définitivement refusé | « compte déjà existant », « adresse non confirmée » : inutile d’insister |

### 2. `resumePendingRegistrations()` dans `AppContext`

Rejoue **la chaîne entière** dès que le réseau revient :

```
createCloudAccount(registration.email, registration.password)
        ↓
registerProfileToCloudWithRetry(profil, instantané Cloud)
        ↓
verifyProfileInCloud(email)          → markAccountSaved + applyCanonicalIds
        ↓
mirrorAccountsToTurso(profil)         (v80.27)
        ↓
forgetRegistration(email)             (le mot de passe disparaît)
```

Deux garde-fous :

- **on ne remplace pas la session d’un autre compte** ouverte sur l’appareil
  (sa fiche part quand même par la sauvegarde générale, qui écrit sous la
  session présente) ;
- une entrée dont le profil a disparu de l’appareil, ou dont le compte est
  déjà confirmé, est simplement retirée.

### 3. Déclencheurs

- au démarrage (2,5 s après l’hydratation) ;
- au **retour du réseau** (`online`), avant la sauvegarde générale ;
- au **retour sur l’application** (visibilité) ;
- toutes les **30 s** tant qu’il reste une inscription à confirmer.

### 4. Ce que voit l’élève

Dans le Centre de synchronisation, quand une inscription attend :

> **1 inscription à confirmer dans Supabase.** Compte créé hors connexion : la
> reprise rejoue l’identité Cloud, la fiche puis la relecture de vérification
> dès que le réseau revient — sans redemander le mot de passe, et sans rien
> écrire sur le téléphone (il reste en mémoire vive seulement).

Le compteur est exposé par le contexte (`pendingRegistrations`) et disparaît
dès la confirmation.

## Limite assumée, dite franchement

Si l’application est **fermée** avant le retour du réseau, le mot de passe
disparaît avec elle (c’est le prix de ne rien écrire sur le disque). Le compte
reste alors utilisable hors ligne sur l’appareil ; sa fiche Cloud part dès
qu’une session quelconque est ouverte sur l’appareil (sauvegarde générale,
toutes les 60 s), et son identité Cloud se crée à la première connexion de
l’élève avec son mot de passe. L’écran de synchronisation le dit, sans promesse
intenable.

## Tests (`tests/inscriptionRepriseV8028.test.mjs`, 11 tests)

1. normalisation de l’adresse et mise à jour sans doublon ;
2. refus d’une entrée sans adresse ou sans mot de passe ;
3. plafond de 8 entrées, les plus récentes gardées ;
4. essais et dernière erreur tracés (200 caractères) ;
5. l’entrée disparaît après confirmation ;
6. **aucune API de stockage** dans le registre, et le mot de passe n’est utilisé
   que pour `createCloudAccount` ;
7. un refus définitif arrête les essais (et pas une panne réseau) ;
8. la chaîne complète est rejouée, Turso comprise, sans remplacer une autre
   session ;
9. l’inscription retient le mot de passe puis le libère **après** la
   confirmation ;
10. les déclencheurs existent (démarrage, réseau, 30 s) ;
11. l’écran affiche le compteur.

## Contrôles

- `npm test` : **446 tests, 441 réussis, 5 ignorés, 0 échec** ;
- `npx tsc -b` : 0 erreur ; `npm run build` : 101 fichiers précachés ;
- `node --test tests/bootBudget.test.mjs` : 5/5 (budgets de démarrage tenus) ;
- `node scripts/verify-apk.mjs` : « ✅ APK conforme ».

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 9 570 annales.

## APK

- `versionCode 136` / `versionName 80.28` — **3 762 600 octets**,
- SHA-256 `ff25d3738b9d1fa688f2daf12bbab7f5e12cee5da2225a9c1a89ff17c52c5eb5`,
- signature **v2 + v3**, même certificat : installation par-dessus la v80.27
  sans réinstallation,
- cache `secure-v136-1`.
