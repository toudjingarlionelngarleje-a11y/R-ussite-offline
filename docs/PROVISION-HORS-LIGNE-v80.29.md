# v80.29 — Même un compte créé hors ligne est enregistré dans Supabase

## La demande

> « Non, même les comptes créés hors ligne doivent aussi être sauvegardés sur Supabase. »

## Ce que la v80.28 ne couvrait pas

La v80.28 rejouait la chaîne complète (identité → fiche → vérification) au
retour du réseau… **tant que l’application restait ouverte** : le mot de passe
était gardé en mémoire vive et disparaissait avec elle. Téléphone fermé entre
l’inscription et le retour d’Internet = compte jamais envoyé.

La raison technique était unique :

```sql
create policy user_profiles_own_insert on public.user_profiles
  for insert to authenticated with check (owner_uid = auth.uid());
```

Une fiche ne peut être écrite que par une session. Or un compte créé hors
connexion n’a ni session ni identité Cloud.

## Le constat qui débloque tout

**Le mot de passe n’est pas nécessaire pour écrire la fiche.** L’application
garde déjà sur l’appareil une empreinte **PBKDF2**
(`pbkdf2$<itérations>$<sel>$<hash>`), et la base sait la vérifier
(`public.verify_pbkdf2`). Et la création de l’identité sait déjà se faire sans
session : `login_or_provision(text, text)` est `security definer` et **accordée
à `anon`**.

Il ne manquait donc qu’une brique : écrire la fiche **une fois**, sans session,
à partir de l’empreinte déjà stockée.

## Ce qui est livré

### 1. Migration `supabase/migrations/20261122260000_provision_hors_ligne_v80_29.sql`

`public.provision_local_profile(p_email, p_password_hash, p_profile jsonb)`,
`security definer`, ouverte à `anon` et `authenticated`, avec des garde-fous
qui ne sont pas décoratifs :

| Garde-fou | Effet |
| --- | --- |
| **insertion seule** | refus `profile_exists` si une fiche existe déjà pour l’adresse |
| **refus si identité existante** | `identity_exists` : aucun compte existant ne peut être approché ni détourné |
| **privilèges forcés serveur** | `role = 'user'`, `plan = 'gratuit'`, `premium_*` et `owner_permissions` à `null`, quoi que contienne la charge utile |
| **propriétaire laissé NULL** | jamais `auth.uid()` : la ligne est rattachée à la première connexion par `claim_account_rows` |
| **empreinte contrôlée** | format `pbkdf2$…` (4 parties), 400 caractères maximum |
| **charge utile bornée** | 32 Ko |
| **adresse validée** | même expression que la contrainte `user_profiles_email_format` |
| **débit limité** | 6 créations par heure et par adresse, dans une table **séparée** (`offline_provision_attempts`) pour ne pas fausser le compteur de connexions |
| **champs facultatifs isolés** | chaque groupe d’`update` est dans son propre bloc `exception` : un type inattendu n’empêche pas la fiche d’exister |

### 2. `src/lib/cloudProvision.ts`

- `isPbkdf2Hash`, `isProvisionableProfile` (adresse réelle exigée : les anciens
  comptes d’appareil `@hors-ligne…` sont écartés, ils n’ont pas d’adresse) ;
- `buildProvisionPayload` : liste blanche stricte, **rôle, plan, privilèges et
  propriétaire jamais transmis** ;
- `provisionLocalProfile` : appelle la fonction serveur avec l’empreinte ;
  distingue `created`, `exists`, `identity_exists`, `retry`, `rejected` ;
- `describeProvisionError` : phrases lisibles.

### 3. Application (`AppContext`)

`provisionPendingAccounts(profiles)` est appelée par `saveAllAccountsToCloud`
**avant** de calculer les comptes à envoyer (donc au démarrage, au retour du
réseau, au retour sur l’application et toutes les 60 s). Quand la session
ouverte est celle d’un compte dont seule la fiche a été écrite, la fiche est
remise « à sauvegarder » pour être **complétée avec toute la progression**
(l’identité vient d’être créée par la connexion).

Le registre gagne `markAccountProvisioned` / `isProvisionedOnly` : un compte
est « enregistré » sans pour autant prétendre que son identité existe. Une vraie
sauvegarde efface ce marqueur, un échec ne le crée jamais.

### 4. Écran de synchronisation

- encart « **N compte(s) créé(s) hors connexion enregistré(s) dans Supabase** » ;
- sous le compte : « **Fiche enregistrée dans Supabase · identité Cloud à la
  première connexion** ».

### 5. Reprise de l’identité (v80.28) conservée

La reprise ne s’arrête plus sur `status === 'synced'` : si seule la fiche a été
écrite (`provisionedAt`), l’identité est encore créée dès que le mot de passe
est en mémoire. Les deux mécanismes se complètent au lieu de s’annuler.

## Vérifié sur un vrai PostgreSQL 16.2

La migration a été exécutée sur PostgreSQL 16.2 avec un schéma de
remplacement (`auth.users`, `auth.uid()`, rôles `anon`/`authenticated`,
`user_profiles` et ses contraintes). Résultats observés :

| Appel | Résultat |
| --- | --- |
| compte neuf `Mariam@Exemple.td` | `{ok:true, id:"local-9"}` — fiche écrite avec `role=user`, `plan=gratuit`, `owner_uid` **vide**, `cloud_connected=true`, `password_hash` intact, matières et jours de repos enregistrés |
| même adresse, seconde fois | `{ok:false, error:"profile_exists"}` — **une seule ligne** en base |
| adresse déjà présente dans `auth.users` | `{ok:false, error:"identity_exists"}` |
| charge utile tentant `role=owner`, `plan=premium`, `owner_uid=…` | ignorée : la fiche reste `user` / `gratuit` / propriétaire vide |
| empreinte `sha256$…` | `{ok:false, error:"invalid_hash"}` |
| adresse `pas-une-adresse` | `{ok:false, error:"invalid_email"}` |
| charge utile de 40 000 octets | `{ok:false, error:"payload_too_large"}` |
| nom d’un caractère | remplacé par la partie locale de l’adresse (`court`), contrainte respectée |
| 8 appels d’affilée | 1 création, 5 `profile_exists`, puis `rate_limited` |

## Contrôles

- 10 nouveaux tests (`tests/provisionHorsLigneV8029.test.mjs`) → `npm test` :
  **456 tests, 451 réussis, 5 ignorés, 0 échec** ;
- `npx tsc -b` : 0 erreur ; `npm run build` : 101 fichiers précachés ;
  budgets de démarrage 5/5 ; `data-manifest --check` : à jour ;
- `node scripts/verify-apk.mjs` : « ✅ APK conforme ».

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 9 570 annales.

## À appliquer avant de livrer

La migration doit être exécutée dans Supabase (SQL Editor) pour que la fonction
existe. Tant qu’elle ne l’est pas, l’application ne casse pas : elle reçoit
« fonction absente », garde le compte en attente et réessaie — l’écran de
synchronisation indique alors « mise à jour du serveur en attente ».

## APK

- `versionCode 137` / `versionName 80.29` — **3 762 599 octets**,
- SHA-256 `b513c55a4167750da22e135abab509fe7c9dccf95a9428e0dd68fece4d06e8c3`,
- signature **v2 + v3**, même certificat : installation par-dessus la v80.28
  sans réinstallation,
- cache `secure-v137-1`.
