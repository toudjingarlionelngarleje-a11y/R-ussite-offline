# Tous les anciens comptes dans le Cloud — v80.5

## Ce qui a été mesuré (13 décembre 2026, projet `bfccjtyaoiubvlpflyee`)

```
9 profils · 9 identités · 0 archive
2 profils sans identité   ← ne peuvent jamais ouvrir de session
2 identités sans profil   ← se connectent mais n’ont aucune fiche à lire
```

Détail des anomalies :

| Compte | État | Pourquoi |
| --- | --- | --- |
| `fortuna...@com` (« Noudjimadji fortuna ») | profil seul | adresse invalide : ce n’est pas une boîte aux lettres |
| `local-file-local-…@hors-ligne.reussite.local` (« Élève ») | profil seul | compte d’appareil créé hors connexion |
| `ronelylanayal6@gmail.com` | identité seule | compte créé côté auth, sans fiche |
| `elianaminguelom@gmail.com` | identité seule | compte créé côté auth, sans fiche |

Autrement dit : **deux comptes ne pouvaient jamais se connecter** et **deux
comptes connectés arrivaient sur une application vide**.

## Réparation appliquée

Fonction serveur **idempotente** `ensure_cloud_account_coverage()`
(`supabase/migrations/20261122180000_cloud_account_coverage.sql`) :

1. **toute identité sans fiche** reçoit un profil minimal (nom déduit de
   l’adresse, à corriger par l’élève) — le compte existe donc réellement ;
2. **toute fiche qui ne peut pas être une identité** (adresse invalide, compte
   d’appareil) est **archivée** dans `account_archives`, sans aucun secret, avec
   sa date de création ;
3. **rien n’est supprimé** : une fiche écartée de la connexion est conservée,
   pas effacée.

Résultat mesuré après exécution :

```
2 profils créés · 2 archives créées

11 profils · 9 identités · 2 archives
0 identité sans profil
2 profils sans identité → les deux sont archivés (adresse invalide, appareil)
```

## Contrôle continu

- Vue `cloud_account_coverage` : `profils`, `identites`, `archives`,
  `profils_sans_identite`, `identites_sans_profil` — une requête, aucun nom.
- L’application appelle la réparation **au plus une fois par jour**, depuis une
  session Cloud, sans bloquer l’élève (`src/lib/cloudCoverage.ts`). Si des
  comptes ont été réparés, elle le dit : « Couverture Cloud réparée — 2 compte(s)
  connecté(s) sans fiche : profil créé · 1 ancien compte archivé. »
- Une adresse sans session Cloud ne peut pas appeler la fonction : la
  réparation attend le prochain démarrage connecté.

## Limite honnête

Une fiche dont l’adresse est invalide (`fortuna...@com`) **ne peut pas** devenir
un compte de connexion : il n’existe aucune boîte aux lettres pour la vérifier.
Elle est conservée (archive), visible du propriétaire, et pourra être rattachée à
une vraie adresse quand l’élève en donnera une — ce rattachement reste une
décision humaine, pas une fusion automatique.

## Preuves

`tests/cloudCoverage.test.mjs` — 5 tests : migration idempotente (profils,
archives, aucun doublon), vue de contrôle sans données personnelles,
déclenchement au plus une fois par jour, message au propriétaire uniquement en
cas de réparation effective, appel non bloquant dans `AppContext`.

Total : **219 tests applicatifs**, 52 tests Elixir, `tsc -b` sans erreur,
`npm run apk:verify` conforme. APK `versionCode 113` / `versionName 80.5`.
