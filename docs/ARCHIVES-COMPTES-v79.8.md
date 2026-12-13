# Tous les anciens comptes sauvegardés dans le Cloud — v79.8 → v79.9

## La règle, énoncée d’abord

Un compte est **sauvegardé dans le Cloud** s’il laisse une trace lisible côté
serveur, que le propriétaire peut relire. Deux familles, deux mécanismes :

| Famille | Peut se connecter ? | Où la copie est rangée | Depuis |
| --- | --- | --- | --- |
| Compte avec **adresse valide** + identifiant (mot de passe ou Google) | oui | `user_profiles` (fiche complète) + `account_backups` (instantanés, 30 max par compte) | v63 / v77.0 |
| Compte **d’appareil**, adresse incomplète, fiche sans identifiant | non, par construction | `account_archives` (nom, adresse, profil, date — **sans aucun secret**) | **v79.8** |

Avant la v79.8, la seconde famille était **écartée** de la réinsertion — à juste
titre, pour qu’un compte sans identité ne réapparaisse pas dans la liste de
connexion — mais **rien n’en était conservé**. Un téléphone perdu, et le dossier
disparaissait.

## Ce qui a été fait côté serveur, et mesuré

Le 22 novembre 2026, sur le projet `bfccjtyaoiubvlpflyee` :

```sql
-- table des archives (RLS activée, trois politiques réservées au propriétaire)
account_archives            : créée — id, email, name, reason, source_label,
                              owner_uid, payload, fingerprint, captured_at
account_archives_owner_select / _insert / _update : is_owner() ou owner_uid = auth.uid()

-- fonction de sauvegarde complète (SECURITY DEFINER, exécution révoquée au public)
backup_all_accounts(p_reason)
```

Exécution de `backup_all_accounts('sauvegarde-complete-v79.8')` :

| Mesure | Avant | Après |
| --- | --- | --- |
| Comptes dans `user_profiles` | 9 | 9 |
| Comptes avec au moins une sauvegarde | 9 | 9 |
| Instantanés dans `account_backups` | 35 | **44** |
| Instantanés des dernières 24 h | 0 | **9** (un par compte) |

Détail par compte après l’exécution :

```
fortuna...@com                                        3
kapukakipela@gmail.com                                4
local-file-local-1796234662653@hors-ligne...          3
mariam2dingamro@gmail.com                             4
moudamanekob@gmail.com                                4
myambayekoubia@gmail.com                              3
ngarbayeadiel@icloud.com                              3
salimata@koudorgmail.com                              3
toudjingarlionelngarleje@gmail.com                   17
```

Vérifications complémentaires :

| Contrôle | Résultat |
| --- | --- |
| Lignes orphelines (`study_sessions`, `personal_notes`, `flashcard_reviews`, `payment_orders`, `teacher_contents` dont le propriétaire n’a pas de profil) | **0** |
| Comptes sans fiche (`auth.users` sans `user_profiles`) | **0** (9 / 9) |
| Politiques RLS sur `account_archives` | 3, toutes réservées au propriétaire |
| Archives existantes | 0 (la table est nouvelle ; le premier envoi vient de l’application) |

## Ce que fait l’application

1. **Réinsertion** (v77.0, inchangée) : tout compte capable de se connecter est
   réinséré puis envoyé (`user_profiles`) — l’écriture déclenche l’instantané.
2. **Archivage** (v79.8) : tout compte retrouvé qui **ne peut pas** se connecter
   est transformé en archive — nom, adresse, profil utile, date, raison — et
   envoyé dans `account_archives`. Rien n’est réinjecté dans l’application,
   aucune connexion n’est rouverte.
3. **Déclencheurs** : au démarrage (après la réinsertion), au retour du réseau,
   au retour au premier plan, et par le bouton « Sauvegarder tous les anciens
   comptes » de l’écran Stockage et synchronisation.
4. **File locale** : une archive non envoyée (pas de session Cloud, coupure) est
   conservée sous `reussite-offline-archive-queue-v1` et repart seule. Rien
   n’est perdu pendant l’attente.
5. **Relecture** : chaque envoi est **relu** (`verifyArchiveInCloud`) avant
   d’être annoncé comme sauvegardé ; une archive déjà présente n’est pas
   renvoyée (identifiant = empreinte du contenu).

## Ce qui n’est jamais archivé

- Le **hash du mot de passe** (`passwordHash`), les **secrets 2FA**, les jetons :
  aucun ne franchit la frontière (test dédié : `tests/accountArchive.test.mjs`,
  « une archive ne contient aucun secret »).
- Les listes et objets imbriqués de progression : l’archive garde l’identité du
  dossier (nom, adresse, rôle, niveau, examen, plan, dates), pas les 759 290
  objets du catalogue.
- Rien d’autre que **les comptes de cet appareil** : le module ne lit jamais les
  fiches d’autres personnes.

## Preuves en CI

`tests/accountArchive.test.mjs` — 9 tests : constitution des archives, priorité
des raisons, absence de secret, idempotence de l’empreinte, compte d’appareil
présent dans l’état courant, rapport chiffré, libellés, liste blanche de champs,
et présence du branchement dans `AppContext` + l’écran.

## Limites, dites nettement

- Un appareil **jamais rallumé** ne peut pas envoyer ses comptes : l’archive
  n’existe qu’à partir du moment où l’application se rouvre.
- Une archive **ne se connecte pas** : c’est une copie de dossier. Pour rendre le
  compte utilisable, il faut une adresse valide — cas connu : `fortuna...@com`
  doit être corrigée, une seule commande côté serveur suffit ensuite.
- L’archivage demande une **session Cloud du propriétaire** (politique RLS) ; un
  appareil sans session garde ses archives en file.
