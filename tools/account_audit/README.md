# account_audit — vérificateur Elixir des comptes

Outil **Elixir** (aucune dépendance) qui relit la sauvegarde des comptes produite par
l’application et vérifie que rien n’a été perdu dans la réinsertion v77.0.

## Pourquoi Elixir ici

L’application (React + TypeScript) et son Cloud (Supabase) ne peuvent pas exécuter la
machine virtuelle BEAM : Vercel n’héberge que Node.js, et l’APK embarque la copie web.
Elixir apporte donc sa valeur **là où la plateforme le permet** — un outil de contrôle
indépendant, hors ligne, sans secret, qui :

- **relit** le même format d’export que l’application, sans navigateur ni réseau ;
- **rejoue la règle de fusion** de `src/lib/accountRestore.ts` (doublons par e-mail, mot de
  passe jamais perdu, champs vides complétés) : deux implémentations indépendantes qui se
  contrôlent mutuellement ;
- **rapproche** l’appareil et le Cloud (comptes à réinsérer, profils Cloud orphelins,
  divergences de plan, de nom ou de niveau) ;
- **sort un code d’erreur** exploitable en script ou en CI (`0` conforme, `2` anomalie).

Le choix d’Elixir n’est pas décoratif : la fusion et le rapprochement sont des
transformations de données immuables, exprimées par filtrage de motifs et réduction, et le
même module pourra être supervisé (processus, `Task.async_stream`) si l’application gagne un
jour un service d’administration hébergé hors de Vercel.

## Installation

Elixir 1.18+ avec Erlang/OTP 27+ (le module `JSON` de la bibliothèque standard en dépend).

```bash
# Debian / Ubuntu
sudo apt install elixir
# macOS
brew install elixir
```

Aucune dépendance à télécharger : `mix deps.get` est inutile.

## Utilisation

```bash
# 1. Dans l’application : Stockage et synchronisation → « Télécharger la sauvegarde »
# 2. Puis :
cd tools/account_audit
./audit.sh --file ~/Downloads/sauvegarde-comptes-2026-11-22.json
```

Ou depuis la racine du dépôt :

```bash
npm run audit:comptes -- --file ~/Downloads/sauvegarde-comptes-2026-11-22.json
```

### Rapprochement avec le Cloud

Exportez les profils Cloud (PostgREST ou `execute_query`) dans un JSON, puis :

```bash
./audit.sh --file appareil.json --cloud cloud.json
```

Le rapport liste les comptes **à réinsérer**, les **orphelins Cloud** et les **divergences**
de plan, de nom ou de niveau.

### Options

| Option | Effet |
| --- | --- |
| `--file <chemin>` | export « Télécharger la sauvegarde » de l’application |
| `--cloud <chemin>` | export des profils Cloud, pour le rapprochement |
| `--json` | rapport JSON (même contenu que le texte) |
| `--strict` | les avertissements comptent aussi comme des anomalies |
| `--version`, `--help` | version et aide |

### Codes de sortie

| Code | Signification |
| --- | --- |
| `0` | sauvegarde complète et cohérente |
| `1` | erreur d’usage, fichier absent ou JSON invalide |
| `2` | anomalie (ou avertissement en `--strict`) |

## Ce que l’outil signale

**Anomalies (bloquantes)** : adresse e-mail invalide, fiche sans e-mail, doublon d’adresse,
compte sans mot de passe ni identifiant Google, progression absente, ancien compte local
prénom seul.

**Avertissements** : inscription non terminée, compte non confirmé dans le Cloud, champ de
profil manquant.

**Jamais** : l’outil n’affiche, ne recopie et ne journalise un mot de passe. Seule sa
**présence** est rapportée, et une empreinte non réversible (`:erlang.phash2/1`) sert
uniquement à détecter deux mots de passe différents entre deux fiches.

## Tests

```bash
cd tools/account_audit
mix test
```

Les tests couvrent la normalisation, la fusion (mêmes attentes que
`tests/accountRestore.test.mjs` de l’application), l’audit, le rapprochement, la lecture de
fichiers et l’interface en ligne de commande, y compris la garantie « aucun secret dans le
rapport ».
