# Réinsertion des anciens comptes Cloud (v75.1) — 22 novembre 2026

## Ce qui s’était passé

La base contenait **9 profils historiques** dans `user_profiles`, mais **aucune identité
d’authentification** (`auth.users` était vide) : les comptes n’existaient que sous forme de lignes
de profil. Après le verrouillage v75.0 (RLS par `auth.uid()`), ces lignes sont devenues
**invisibles et non connectables** — elles n’avaient plus de propriétaire.

## Ce qui a été fait

1. Pour chaque compte réellement joignable : création d’une **identité GoTrue** (e-mail confirmé,
   mot de passe technique aléatoire, jamais communiqué) + **rattachement des données**
   (`owner_uid`) des sessions, notes, flashcards, signalements, paiements.
2. Le **mot de passe de l’élève n’a pas été touché** : à la connexion, `login_or_provision`
   vérifie l’empreinte PBKDF2 en base (546 ms), réécrit l’empreinte bcrypt de GoTrue et ouvre la
   session. Aucun mot de passe n’est envoyé ni stocké en clair.
3. `account_backups` : les sauvegardes de **comptes de test internes** (`qa-sec@`, `other-qa@`,
   `qa-test@`) ont été supprimées ; les 28 sauvegardes de vrais comptes sont intactes.
4. Nouvelle fonction `claim_my_rows()` : un compte connecté par Google (ou lien magique) récupère
   automatiquement ses propres lignes.

## État des 9 comptes

| Compte | Adresse | Identité | Propriétaire | Connexion |
|---|---|---|---|---|
| Toudjingar Lionel (propriétaire) | toudjingarlionelngarleje@gmail.com | ✅ | ✅ | mot de passe habituel |
| Moon | moudamanekob@gmail.com | ✅ | ✅ | **accès temporaire** (voir ci-dessous) |
| Mariam Christelle | mariam2dingamro@gmail.com | ✅ | ✅ | **accès temporaire** |
| Koubia | myambayekoubia@gmail.com | ✅ | ✅ | mot de passe habituel |
| AdielX | ngarbayeadiel@icloud.com | ✅ | ✅ | mot de passe habituel |
| Koudor salimata | salimata@koudorgmail.com | ✅ | ✅ | mot de passe habituel |
| Kipela | kapukakipela@gmail.com | ✅ | ✅ | mot de passe habituel |
| Noudjimadji fortuna | `fortuna...@com` | ❌ | ❌ | **adresse invalide** : à corriger |
| Élève (compte local) | `local-file-…@hors-ligne.reussite.local` | ❌ | ❌ | compte d’appareil, pas un compte Cloud |

## Les deux cas particuliers

- **Moon et Mariam Christelle** n’avaient **aucune empreinte de mot de passe** en base (elle n’avait
  jamais été synchronisée). Un **accès temporaire** leur a été posé (bcrypt + PBKDF2 recalculés côté
  serveur). Les identifiants sont dans `secrets/acces-temporaires.json`, **hors dépôt** (dossier ignoré par Git) : à transmettre
  en privé, et à remplacer par l’élève via « Changer mon mot de passe ».
- **Noudjimadji fortuna** a une adresse tronquée (`fortuna...@com`) : impossible de créer une
  identité ou d’envoyer un lien. Il faut l’adresse exacte pour le réinsérer (une seule commande).

## Vérifications exécutées

```
auth.users                                  7 (tous confirmés)
auth.identities                             7
profils rattachés à un propriétaire         7 / 9
propriétaire (session simulée) voit         9 profils, is_owner() = true
login_or_provision(kapukakipela, faux)      {"ok":false,"error":"invalid_credentials"}  → compte reconnu
login_or_provision(moudamanekob, temp)      {"ok":true,"uid":"a84d1e7c…"}              → session provisionnée
login_or_provision(inconnu, …)              {"ok":false,"error":"no_cloud_account"}
anon lit user_profiles                      false
paiements / sauvegardes lisibles par anon   false / false
```

## À faire côté application (une seule fois, par appareil)

L’application ouvre la session Cloud **au moment de la connexion**. Sur un appareil déjà connecté
depuis une ancienne version, il faut donc **se reconnecter une fois** (onglet « Connexion », adresse
+ mot de passe) pour que le propriétaire retrouve la liste complète de ses comptes et que la
synchronisation reparte. Ensuite la session est conservée (rafraîchissement automatique du jeton).
