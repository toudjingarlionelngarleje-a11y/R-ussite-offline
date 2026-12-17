# Mot de passe Cloud du Propriétaire — v80.21

**Version publiée :** `80.21` · `versionCode 129` · APK **3 815 758 octets**
**Empreinte SHA-256 :** `2ea430c283fe553d8922a50f5852dd2a98d2e39c292e44e466d3a06bf4577925`
**Cache PWA :** `reussite-offline-secure-v129-1` · **Régressions :** 351 tests, 0 échec · typage 0 erreur.

---

## Le besoin

> « Ajoutes une option permettant de modifier le mot de passe du Cloud en cas
> d’oubli pour le compte propriétaire. »

Jusqu’ici, deux impasses :

1. **Aucune option de changement de mot de passe** n’existait dans l’application —
   ni pour un élève, ni pour le propriétaire. Pour changer son mot de passe, il
   fallait passer par le lien envoyé par e-mail.
2. Ce lien dépend d’une **messagerie** : quand le courriel n’arrive pas (adresse
   filtrée, boîte inaccessible, plafond d’envoi), le propriétaire se retrouve
   dehors, avec ses 250 matières et sa progression derrière une porte fermée.

## Les deux chemins livrés

### 1. Session ouverte — changer le mot de passe sans l’ancien

**Où :** Espace Propriétaire → bouton **« Mot de passe Cloud »** → Centre de
synchronisation → panneau **« Mot de passe Cloud du Propriétaire »**.

Le propriétaire saisit deux fois un nouveau mot de passe. L’ancien n’est pas
demandé : la session Cloud ouverte prouve déjà l’identité, et le panneau
n’apparaît qu’au compte propriétaire (`isOwnerProfile`).

Ce que fait le serveur (`owner_set_cloud_password`, réservé au rôle
`authenticated` **et** à la session propriétaire) :

- réécrit `auth.users.encrypted_password` en **bcrypt** (connexion GoTrue) ;
- réécrit `user_profiles.password_hash` en **PBKDF2 120 000** (connexion hors
  ligne et `login_or_provision`) ;
- refuse un mot de passe de moins de 8 caractères.

Côté appareil, l’empreinte locale du profil est réalignée dans la foulée : sans
cela, l’application aurait accepté le nouveau mot de passe en ligne et l’aurait
refusé hors connexion.

### 2. Oubli total — la clé de secours

**Création :** même panneau, bouton **« Créer une clé de secours »**.
La clé s’affiche **une seule fois** : 24 caractères en 6 groupes de 4
(`7K2M-9QX4-ABCD-EFGH-JKLM-NPQR`), alphabet sans `I`, `O`, `0`, `1` — soit
**120 bits d’entropie**.

- Le serveur ne reçoit que l’**empreinte PBKDF2 salée** de la clé
  (`pbkdf2$120000$…$…`), jamais la clé ;
- la table `owner_password_recovery` est fermée (RLS forcée, aucun droit
  `select`/`insert` pour `anon` ni `authenticated`) ;
- le panneau n’écrit rien dans `localStorage`, `sessionStorage` ou IndexedDB.

**Récupération :** écran de connexion → onglet « Se connecter » →
**« Mot de passe Cloud oublié — compte propriétaire (clé de secours) »**.
Adresse + clé + nouveau mot de passe, sans session et sans courriel.

`owner_recover_password` (seule fonction joignable sans session) vérifie
l’adresse contre `public.app_owners`, compare l’empreinte, réécrit bcrypt **et**
PBKDF2, puis **supprime la clé** : elle ne sert qu’une fois. Cinq essais ratés en
15 minutes bloquent la clé (`trop_d_essais`) — même la bonne clé est refusée
pendant le blocage. Toute identité douteuse renvoie le même refus `cle_invalide` :
la fonction ne dit jamais si un compte existe.

La **2FA n’est pas contournée** : après récupération, la connexion demande
toujours le code 2FA du propriétaire.

## Preuves exécutées sur la base réelle

Migration appliquée au projet `bfccjtyaoiubvlpflyee` (fichier rejouable :
`supabase/migrations/20261122250000_mot_de_passe_proprietaire_v80_21.sql`).

| Contrôle | Résultat |
| --- | --- |
| `anon` peut appeler `owner_recover_password` | ✅ `true` |
| `anon` peut appeler `owner_set_cloud_password` / `owner_set_recovery_key` / `owner_password_state` | ✅ `false` (droits retirés à `PUBLIC`, rendus à `authenticated` seulement) |
| `anon` / `authenticated` peuvent lire `owner_password_recovery` | ✅ `false` |
| Récupération sur compte de test : bcrypt vérifie le nouveau mot de passe | ✅ `true` |
| PBKDF2 vérifie le nouveau mot de passe | ✅ `true` |
| L’ancien mot de passe est refusé | ✅ `true` |
| Clé consommée après succès | ✅ `0` clé restante |
| Clé fausse → `cle_invalide`, compteur d’essais incrémenté | ✅ |
| 5 essais ratés → `trop_d_essais`, bonne clé comprise | ✅ |
| Changement direct sous session propriétaire (transaction annulée) | ✅ bcrypt + PBKDF2 réécrits |
| Compte de test et entrées d’essai supprimés ensuite | ✅ `app_owners` = 1 (le propriétaire), 0 clé |

Le mot de passe du vrai propriétaire n’a **pas** été touché : les essais ont eu
lieu sur un compte de test créé puis supprimé, et la vérification du chemin
direct s’est déroulée dans une transaction annulée.

## Fichiers

- `supabase/migrations/20261122250000_mot_de_passe_proprietaire_v80_21.sql` —
  table, cinq fonctions, droits.
- `src/lib/ownerPassword.ts` — clé (génération, normalisation, forme),
  empreinte, appels RPC, messages en français.
- `src/components/OwnerCloudPasswordPanel.tsx` — panneau du propriétaire
  (changement + clé de secours).
- `src/components/OwnerPasswordRecoveryPanel.tsx` — récupération depuis l’écran
  de connexion.
- `src/context/AppContext.tsx` — `changeOwnerCloudPassword` (RPC + réalignement
  de l’empreinte locale).
- `tests/ownerPasswordV8021.test.mjs` — **16 tests**.
- `src/screens/StorageSyncScreen.tsx`, `src/screens/OwnerHubScreen.tsx`,
  `src/screens/AuthScreen.tsx` — points d’entrée.

## Utilisation

1. **Changer le mot de passe :** Espace Propriétaire → « Mot de passe Cloud » →
   saisir deux fois le nouveau mot de passe → « Enregistrer ».
2. **Préparer l’oubli :** même panneau → « Créer une clé de secours » → noter la
   clé affichée (elle ne revient plus).
3. **Récupérer sans session :** écran de connexion → « Mot de passe Cloud oublié
   — compte propriétaire » → adresse + clé + nouveau mot de passe → se connecter
   (le code 2FA reste demandé) → recréer une clé.
