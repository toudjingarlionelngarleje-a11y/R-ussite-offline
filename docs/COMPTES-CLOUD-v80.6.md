# Tous les comptes dans le Cloud, propriétaire compris — v80.6

## La demande

> « Tous les anciens comptes, même le compte propriétaire, doivent revenir et
> être enregistrés dans le Cloud. »

La v80.5 avait réparé la **base** (11 profils, 9 identités, 2 archives). Il
restait un défaut visible : l’écran « Comptes sauvegardés dans le Cloud »
comptait les profils **présents sur l’appareil**. Sur un téléphone neuf il
annonçait donc « 0 compte » alors que le serveur en contenait 11 — impossible de
vérifier qu’un ancien compte était revenu, et impossible de voir que le compte
propriétaire était bien là.

## Ce qui a été mesuré dans la base (13 décembre 2026, projet `bfccjtyaoiubvlpflyee`)

```text
11 profils · 9 identités · 2 archives · 2 fiches sans mot de passe
```

| Compte | `a_identite` | Mot de passe | État |
| --- | --- | --- | --- |
| `toudjingarlionelngarleje@gmail.com` (propriétaire) | oui | oui | 10 559 octets, sessions + notes |
| `moudamanekob` | oui | oui | 164 octets |
| `mariam2dingamro` | oui | oui | 164 octets |
| `myambayekoubia` | oui | oui | 5 753 octets |
| `ngarbayeadiel` | oui | oui | 5 744 octets |
| `salimata@koudorgmail.com` | oui | oui | 362 octets |
| `kapukakipela` | oui | oui | 5 828 octets |
| `elianaminguelom@gmail.com` | oui | **non** | fiche vide (2 octets) |
| `ronelylanayal6@gmail.com` | oui | **non** | fiche vide (2 octets) |
| `fortuna...@com` | non | oui | archivée, 5 945 octets |
| `local-file-local-…@hors-ligne…` | non | oui | archivée, 8 813 octets |

Le propriétaire avait bien une identité et une empreinte : il ne manquait pas de
la base, il manquait de l’**inventaire affiché**.

## Les deux vrais défauts corrigés

### 1. Deux comptes ne pouvaient pas se connecter

`elianaminguelom@gmail.com` et `ronelylanayal6@gmail.com` existaient dans
`auth.users` (mot de passe accepté par le serveur) mais leur fiche n’avait
**aucune empreinte**. `login_or_provision` comparait donc le mot de passe à
`NULL` et répondait `invalid_credentials` — alors que l’authentification, elle,
acceptait. C’est exactement le symptôme « mes identifiants sont bons mais
l’application refuse ».

Correctif (migration `20261122190000_cloud_roster_v80_6.sql`, appliquée) :

- rattrapage `password_hash = auth.users.encrypted_password` pour les fiches sans
  empreinte ;
- `login_or_provision` lit désormais
  `coalesce(profile.password_hash, auth.users.encrypted_password)` ;
- la vérification accepte les **deux formats** : `pbkdf2$itérations$sel$hash`
  (application) et `$2a$/$2b$/$2y$` (serveur), via la fonction
  `verify_password_hash(text, text)` ;
- après une connexion réussie, la fiche est **complétée** (`owner_uid`,
  `password_hash`) et renvoyée rechargée.

Preuve mesurée sur un compte QA jetable dont l’empreinte était **bcrypt seule** :

```text
connexion correcte   → ok: true, cloud_state renvoyé, owner_uid rattaché
mauvais mot de passe → invalid_credentials
```

Le compte QA a ensuite été supprimé intégralement (`auth.identities`,
`auth.users`, profil, tentatives). Compteurs revenus à `11 / 9 / 2 / 0`.

### 2. L’inventaire lisait l’appareil, pas le serveur

Nouvelle vue `public.cloud_account_roster` :

- `security_invoker = true` → les politiques RLS existantes s’appliquent : un
  élève voit sa fiche, le Propriétaire voit toutes les fiches ;
- colonnes : `id`, `email`, `name`, `role`, `created_at`, `updated_at`,
  `a_mot_de_passe` (**booléen**, jamais le hash), `a_identite`, `taille_etat` ;
- `revoke all … from anon` + `grant select … to authenticated` : aucune lecture
  anonyme.

`src/lib/cloudRoster.ts` lit cette vue et les archives ; `StorageSyncScreen.tsx`
affiche une carte `cloud-roster` :

```text
12 compte(s) enregistré(s) dans le Cloud · 9 avec identifiant et mot de passe
2 conservé(s) mais non connectable(s) · 2 archive(s) · compte propriétaire présent
```

Chaque ligne porte son badge « propriétaire », « identifiant », « mot de passe »
ou « Ko de données ». Le bouton **Recharger** relit le serveur ; un échec réseau
s’affiche comme un échec (« inventaire indisponible »), jamais comme un zéro
trompeur.

Le propriétaire n’est jamais archivé : `isOwnerProfile` le protège, et s’il
manquait de la vue, la phrase l’écrirait noir sur blanc —
« compte propriétaire absent ».

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `supabase/migrations/20261122190000_cloud_roster_v80_6.sql` | vue `cloud_account_roster`, `verify_password_hash`, rattrapage, `login_or_provision` |
| `src/lib/cloudRoster.ts` | lecture du serveur, résumé, phrase factuelle |
| `src/screens/StorageSyncScreen.tsx` | carte d’inventaire, rechargement, archives |
| `src/context/AppContext.tsx` | empreinte PBKDF2 systématique après connexion |
| `tests/cloudRoster.test.mjs` | 6 tests (vue sans hash, double format, résumé, propriétaire, phrase, écran) |

## Contrôles

```text
tsc -b               0 erreur
npm run build        OK (100 fichiers précachés)
npm test             225 tests — 225 passés, 0 échec
APK                  3 787 085 octets · code 114 · 80.6
SHA-256              caf41aab926c0498ade4d8b1828ca73b211d28e421b34b0df6c85325b3be8c2d
signature            v2 + v3 vérifiées
cache                secure-v114-1
```

## Ce qui reste impossible sans vous

La connexion **Google** reste désactivée côté serveur
(`external_google_enabled: false`, aucun identifiant Google configuré). Ce n’est
pas un défaut de code : la procédure est dans `docs/GOOGLE-CONNEXION.md`.
L’application détecte le refus, retire le bouton et propose la voie qui
fonctionne (adresse + mot de passe) — plus aucune page blanche.
