# v80.30 — « Cloud non configuré sur cette installation » : cause et correction

## Le symptôme, tel qu’il était à l’écran

Capture du téléphone, écran « Centre de synchronisation » :

> **Cloud non configuré sur cette installation** — Cette copie de l’application
> ne contient pas les identifiants Cloud. Ouvre le site officiel
> (reussite-offline.vercel.app) pour lire les comptes, ou réinstalle
> l’application.
>
> **Cette installation ne contient pas les identifiants Cloud : la session ne
> peut pas s’ouvrir ici.**
>
> **La liste n’a pas pu être lue.** — La console serveur n’est pas encore
> installée sur ce projet Cloud.

Autrement dit : sur le téléphone, **aucun compte ne pouvait être enregistré**
dans Supabase ni dans Turso, puisqu’aucune session ne pouvait s’ouvrir. Le site,
lui, fonctionnait parfaitement.

## La cause, mesurée

Le client Cloud lit deux variables **au moment du build** :

```ts
// src/lib/supabaseSync.ts
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
```

Or `.env` est ignoré par Git, et **les APK v80.24 → v80.29 ont été construits
dans un environnement sans `.env`**. Vite a donc remplacé ces deux expressions
par `undefined` dans le bundle embarqué : l’application installée s’est déclarée
« non configurée »… alors que Vercel, lui, fournit les variables au build du
site. Le site marchait, l’APK non.

Preuve, en lisant directement les archives publiées dans le dépôt :

| APK | Adresse Supabase | Clé anon |
| --- | --- | --- |
| 120 (construit avec `.env`) | `https://bfccjtyaoiubvlpflyee.supabase.co` | présente (rôle `anon`) |
| 130 | **absente** | **absente** |
| 134 | **absente** | **absente** |
| 137 (v80.29) | **absente** | **absente** |

Et la vérification d’APK de l’époque répondait quand même « ✅ APK conforme » :
elle contrôlait la version, la signature et les fichiers embarqués, **jamais la
configuration Cloud**.

## La correction

### 1. `.env.production` versionné

Les deux identifiants **publics** sont désormais dans le dépôt :

```
VITE_SUPABASE_URL=https://bfccjtyaoiubvlpflyee.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…   (rôle « anon »)
```

Pourquoi c’est sans danger : ces valeurs partent **dans le bundle de toute
application cliente**, site compris. La clé `anon` ne donne aucun droit par
elle-même — chaque table est protégée par RLS (`auth.uid()`), et le jeton Turso
ne quitte jamais le serveur. `.env` (secrets personnels) reste ignoré par Git ;
`.env.production` ne l’est pas.

Vite charge `.env.production` pour tout build de production, **y compris
`vite build --base=./` utilisé pour l’APK**. Et une variable déjà définie dans
l’environnement (Vercel, CI) garde la priorité : rien n’est écrasé.

### 2. Un garde-fou de build (`scripts/check-cloud-env.mjs`)

Branché en `prebuild` : `npm run build` refuse de produire un bundle si
`VITE_SUPABASE_URL` ou `VITE_SUPABASE_ANON_KEY` manque, ou ne ressemble pas à ce
qu’il doit être (adresse `https://<projet>.supabase.co`, JWT de rôle `anon`).

### 3. Une vérification d’APK qui regarde enfin le Cloud

`scripts/verify-apk.mjs` lit les fichiers JavaScript embarqués et refuse l’APK
si l’hôte Supabase ou la clé anon n’y figurent pas :

```
Cloud : identifiants embarqués · https://bfccjtyaoiubvlpflyee.supabase.co
```

C’est exactement le contrôle qui manquait : appliqué à l’APK 137, il répondait
« l’APK n’embarque pas l’adresse du projet Cloud : il afficherait « Cloud non
configuré » ». Appliqué à l’APK 138, il passe.

### 4. Un test qui empêche le retour du défaut

`tests/cloudConfigV8030.test.mjs` (8 tests) vérifie notamment que **l’APK
publié dans le dépôt contient réellement** l’adresse et la clé anon. Une
régression serait donc détectée avant la livraison, pas sur le téléphone d’un
élève.

## Ce qu’il faut faire sur le téléphone

Installer l’APK **138 (v80.30)** par-dessus l’actuelle : même certificat, donc
mise à jour sans réinstallation, comptes et progression conservés. L’ancienne
version continuera d’afficher « Cloud non configuré » — c’est normal, elle ne
contient pas les identifiants.

⚠️ La migration `20261122260000_provision_hors_ligne_v80_29.sql` (v80.29) doit
par ailleurs être exécutée dans Supabase → SQL Editor. Tant qu’elle ne l’est
pas, les comptes créés hors ligne restent en attente et l’écran affiche « mise à
jour du serveur en attente ». Le message « la console serveur n’est pas encore
installée sur ce projet Cloud » vient de la même cause : les fonctions du
panneau Propriétaire (`owner_console`, v80.11) ne sont pas dans la base.

## Contrôles

- `npm test` : **464 tests, 463 réussis, 1 ignoré, 0 échec** ;
- `npx tsc -b` : 0 erreur ; `npm run build` : contrôle des identifiants puis
  101 fichiers précachés ;
- `node scripts/verify-apk.mjs` : APK 138, **« Cloud : identifiants
  embarqués »**, signature v2 + v3, « ✅ APK conforme » ;
- aucune donnée exposée : clé `anon` publique par conception, RLS partout,
  jeton Turso côté serveur uniquement.

## APK

- `versionCode 138` / `versionName 80.30` — **3 824 034 octets**,
- SHA-256 `6cc5b1b7e6b78d3f549613d0f350e7096aabec9844cc776d20f1cf33cf3f443f`,
- même certificat : installation par-dessus la v80.29 sans réinstallation,
- cache `secure-v138-1`.

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 9 570 annales.
