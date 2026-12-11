# v77.0 — Réinsertion et sauvegarde Cloud de tous les anciens comptes

**Date** : 22 novembre 2026 · **Version** : 77.0 · **Code APK** : 86 · **Modèle** : `reinsertion-comptes`

## Ce qui a été demandé

> « Réinsère tous les anciens comptes qui étaient sur l’application et sauvegarde-les dans le cloud de la nouvelle version. »

Deux choses différentes se cachaient derrière cette phrase :

1. **les comptes déjà présents dans le Cloud** : ils doivent tous être là, complets, et disposer d’une sauvegarde fraîche dans la nouvelle version ;
2. **les comptes qui n’existent que sur un téléphone** (créés par une ancienne version de l’application, dans un état que la version actuelle ne lit plus) : ils doivent revenir dans l’application **et** monter dans le Cloud.

## 1. État vérifié du Cloud (base `bfccjtyaoiubvlpflyee`)

| Contrôle | Résultat |
| --- | --- |
| Comptes dans `user_profiles` | **9** |
| Comptes sans mot de passe enregistré | **0** |
| Comptes sans progression (`cloud_state_json`) | **0** |
| Comptes sans aucune archive | **0** |
| E-mails archivés sans profil correspondant | **0** |
| Sauvegardes avant l’opération | 26 (`initial` 9, `update` 17) |
| **Sauvegardes créées pour la v77.0** | **9** (une par compte, `reason = reinsertion-v77.0`) |
| Sauvegardes après l’opération | **35** |
| Comptes sans sauvegarde v77.0 | **0** |

Chaque nouvelle sauvegarde contient le profil complet (sans le secret du mot de passe,
volontairement exclu des archives), la progression `cloud_state_json`, la date de capture
et la version de restauration. Les **9 comptes sont donc réinsérés et sauvegardés dans le
Cloud de la nouvelle version**.

> Les archives `account_backups` ne contiennent **jamais** le hash du mot de passe
> (`to_jsonb(old) - 'password_hash'`). Un compte supprimé du Cloud peut donc retrouver son
> profil et sa progression, mais jamais son mot de passe : c’est une protection, pas un oubli.
> Les comptes encore présents gardent leur mot de passe intact dans `user_profiles`.

## 2. Réinsertion des comptes de l’appareil (nouveau moteur v77.0)

Les versions précédentes ont écrit les comptes à plusieurs endroits :

- l’état principal de l’application (IndexedDB `reussite-offline-db` / `main_state_v1`) ;
- la **copie de secours** `reussite_offline_fallback_v1` (celle qui sert quand IndexedDB est bloqué) ;
- d’anciennes clés telles que `reussite_offline_state_v1/v2/v3`, `reussite_state_backup_v1/v2`,
  `reussite_profiles_v1`, `reussite-profiles-v1`, `reussite_accounts_v1`, `nova_profiles_v1` ;
- d’éventuels états chiffrés (`AES256GCM$…`), déchiffrés localement avant lecture.

`src/lib/accountRestore.ts` :

1. **explore** ces sources sans jamais bloquer l’application (valeur > 4 Mo ignorée, JSON
   invalide ignoré, aucune exception propagée) ;
2. **extrait** les profils quel que soit le schéma (`profiles`, `accounts`, `users`,
   `state.profiles`, `data.accounts`, tableau direct…) ;
3. **normalise** chaque fiche (adresse en minuscules, catégorie, niveau, plan, dates,
   consentement) et **écarte** les anciens « comptes locaux » prénom seul (`offlineOnly`) ;
4. **fusionne les doublons par e-mail** : la fiche de l’application a priorité, l’ancienne
   ne complète que les champs vides. **Un mot de passe utilisable ne se perd jamais** ; la
   date de création la plus ancienne est conservée ; les divergences sont signalées ;
5. **planifie** : comptes à réinsérer, à mettre à jour, déjà à jour, écartés ;
6. **envoie** chaque compte au Cloud avec **une reprise** en cas d’échec ;
7. **relit** chaque compte dans le Cloud avant de le déclarer sauvegardé, et met à jour le
   registre local (`cloudAccountLedger`) pour la sauvegarde continue.

### Déroulement dans l’application

- **Au démarrage** : la réinsertion s’exécute **automatiquement**, une fois par session, dès
  que l’appareil est en ligne et le Cloud configuré — silencieusement, sans interrompre l’élève.
- **Écran « Stockage et synchronisation »** → carte **« Anciens comptes (v77.0) »** :
  - bouton **« Réinsérer et sauvegarder les anciens comptes »** ;
  - bouton **« Lier tous les comptes au Cloud »** (sauvegarde forcée de tous les comptes) ;
  - bouton **« Télécharger la sauvegarde »** : fichier JSON lisible (nom, e-mail, catégorie,
    niveau, plan, statut Cloud) — **aucun mot de passe ni code secret** ;
  - rapport immédiat : sources explorées, comptes retrouvés, réinsérés, mis à jour, écartés.

### Garanties

| Garantie | Mise en œuvre |
| --- | --- |
| Aucun compte perdu | toutes les sources de l’appareil sont explorées, pas seulement l’état courant |
| Aucun compte inventé | une fiche sans e-mail valide, sans mot de passe et sans identifiant Google est écartée, jamais créée |
| Aucune donnée écrasée par du vide | la fusion ne remplit que les champs vides et garde le mot de passe existant |
| Aucun doublon | comparaison des e-mails en minuscules, identifiant Cloud conservé |
| Aucun secret dans les archives | `account_backups` exclut `password_hash` par construction |
| Aucun blocage hors ligne | la réinsertion locale est immédiate, l’envoi reprend dès le retour du réseau |
| Aucune lecture d’autres personnes | seules les données présentes sur l’appareil et le profil Cloud de l’utilisateur sont utilisées |

## 3. Vérifications

- **17 nouveaux tests** (`tests/accountRestore.test.mjs`) : extraction multi-schémas, normalisation,
  comptes locaux historiques, compte Google sans mot de passe, fusion sans perte de hash,
  date de création la plus ancienne, conflits, planification insertion / mise à jour / inchangé,
  casse d’adresse, reprise après échec, comptage des insertions et mises à jour, lecture des
  clés locales et rejet du bruit.
- **88 tests au total**, tous au vert.
- Typage strict (`npx tsc -b`) sans erreur ; build web et APK signé v2 + v3.
- Contrôles SQL après opération : 9 comptes, 0 sans mot de passe, 0 sans progression,
  0 sans sauvegarde v77.0, 0 e-mail archivé sans profil.

## 4. Liens

- Application : <https://reussite-offline.vercel.app>
- Installation guidée : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- Empreinte SHA-256 : <https://reussite-offline.vercel.app/get/reussite-offline.apk.sha256>
- APK de la version : <https://reussite-offline.vercel.app/downloads/reussite-offline-86.apk>
- Métadonnées de version : <https://reussite-offline.vercel.app/app-release.json>
- Release GitHub : <https://github.com/toudjingarlionelngarleje-a11y/R-ussite-offline/releases/tag/v77.0>
