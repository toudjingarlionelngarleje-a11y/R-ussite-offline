# v77.1 — Un vérificateur de comptes écrit en Elixir

**Date** : 22 novembre 2026 · **Outil** : `tools/account_audit` · **Version** : 1.0.0 ·
**Application** : v77.1 (APK 87) — même expérience élève, export de sauvegarde enrichi

## La demande

> « Utilise le langage de programmation comme Elixir pour améliorer l’application. »

## La contrainte technique, dite franchement

L’application est une PWA React/TypeScript, son APK embarque la même copie web, et son
backend est Supabase (PostgreSQL) déployé par Vercel. **Aucune de ces plateformes n’exécute
la machine virtuelle BEAM** : Vercel ne propose que Node.js, et Supabase Edge Functions
tourne sous Deno. Réécrire l’application en Elixir/Phoenix supposerait donc :

- un **nouvel hébergement** pour un serveur Phoenix (Fly.io, Render, VPS…) ;
- la **perte du mode hors ligne** immédiat (l’application ne serait plus qu’un client réseau) ;
- la reconstruction de l’APK, du service worker et des 150 000 chapitres embarqués.

Aucun de ces changements n’améliore l’élève : il dégraderait le fonctionnement hors ligne,
qui est la raison d’être de l’application.

**Elixir est donc utilisé là où il apporte une valeur réelle et vérifiable** : un outil de
contrôle indépendant, hors ligne, sans secret, qui vérifie exactement la fonctionnalité
livrée en v77.0 — la réinsertion et la sauvegarde Cloud des anciens comptes.

## Ce que l’outil Elixir apporte

### 1. Une seconde implémentation de la règle de fusion

`src/lib/accountRestore.ts` (TypeScript) fusionne les fiches par e-mail : la fiche actuelle
a priorité, l’ancienne ne complète que les champs vides, un mot de passe utilisable n’est
jamais perdu, la date de création la plus ancienne est conservée.

`tools/account_audit/lib/account_audit.ex` rejoue **la même règle** en Elixir, avec les
mêmes attentes de test. Deux implémentations indépendantes qui doivent tomber d’accord :
c’est le meilleur moyen de détecter une régression silencieuse dans l’une ou l’autre.

### 2. Un audit de sauvegarde exploitable

L’outil relit le JSON produit par le bouton **« Télécharger la sauvegarde »** de
l’application et signale :

| Gravité | Constat |
| --- | --- |
| anomalie | adresse e-mail invalide, fiche sans e-mail |
| anomalie | **doublon** : même adresse présente plusieurs fois |
| anomalie | compte **sans mot de passe ni identifiant Google** (impossible à ouvrir) |
| anomalie | **progression absente** (`cloud_state_json` manquant) |
| anomalie | ancien compte local prénom seul (volontairement écarté) |
| avertissement | inscription non terminée, compte non confirmé dans le Cloud, champ de profil manquant |

### 3. Un rapprochement appareil ↔ Cloud

Avec un second fichier (export des profils Cloud), l’outil répond à la question de la
demande précédente — « est-ce que tous les anciens comptes sont bien dans le Cloud ? » :

- **à réinsérer** : présents sur l’appareil, absents du Cloud ;
- **orphelins Cloud** : présents dans le Cloud, absents de l’appareil ;
- **divergences** : plan, nom ou niveau différents entre les deux côtés.

### 4. Un contrat automatisable

Codes de sortie `0` (conforme), `1` (usage ou lecture), `2` (anomalie), rapport `--json`
pour un script ou une CI, mode `--strict` pour traiter les avertissements comme des
échecs.

## Choix d’ingénierie

- **Zéro dépendance** : uniquement la bibliothèque standard (Elixir 1.18 / OTP 27, module
  `JSON`). `mix deps.get` n’est jamais nécessaire — l’outil fonctionne hors ligne, y compris
  sur un poste sans accès à Hex.pm.
- **Aucun secret manipulé** : le mot de passe n’est jamais conservé ni affiché ; seule sa
  présence est rapportée, et une empreinte non réversible (`:erlang.phash2/1`) permet de
  détecter deux mots de passe différents entre deux fiches.
- **Données immuables** : normalisation, fusion et rapprochement sont des fonctions pures,
  donc testables sans réseau et sans base.
- **Un escript** : `mix escript.build` produit un exécutable autonome (`account_audit`), et
  `audit.sh` le construit à la première utilisation.

## Utilisation

```bash
# depuis l’application : Stockage et synchronisation → « Télécharger la sauvegarde »
cd tools/account_audit && ./audit.sh --file ~/Downloads/sauvegarde-comptes.json

# rapprochement avec un export des profils Cloud
./audit.sh --file appareil.json --cloud cloud.json

# rapport JSON + échec sur avertissement
./audit.sh --file export.json --json --strict
```

Depuis la racine du dépôt :

```bash
npm run audit:comptes -- --file ~/Downloads/sauvegarde-comptes.json
npm run test:elixir
```

## Vérifications

- **29 tests Elixir, 0 échec** (`mix test`, ou `elixir test/run_tests.exs` sans Mix) :
  normalisation, fusion, audit, schéma d’export, rapprochement, lecture de fichiers, CLI et
  absence de secret dans le rapport.
- **Exécution réelle** sur un export de 2 comptes puis sur un rapprochement appareil/Cloud :
  sorties texte et JSON vérifiées, codes de sortie `0` et `2` conformes.
- Côté application, **rien ne change pour l’élève** : seul l’export de sauvegarde gagne des
  champs (`schemaVersion`, `version`, `passwordPresent`, `audit`) et sa construction devient une
  fonction pure testée. APK **87** signé v2 + v3, cache `secure-v87-1`, site v77.1.

## Limites assumées

- L’outil **n’écrit rien** : il ne réinsère pas les comptes à la place de l’application. La
  réinsertion réelle reste celle de la v77.0 (téléphone → Cloud), et le rapprochement sert à
  la contrôler.
- Un service Elixir **permanent** (Phoenix + Oban pour les reprises, supervision des envois)
  est possible, mais il exige un hébergement hors Vercel. Il n’a pas été déployé ici : sans
  hébergement, il ne serait qu’un fichier de plus.

## Liens

- Application (v77.1) : <https://reussite-offline.vercel.app>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- Code de l’outil : [`tools/account_audit`](../tools/account_audit)
- Release applicative : <https://github.com/toudjingarlionelngarleje-a11y/R-ussite-offline/releases/tag/v77.1>
