# « Ça ne marche toujours pas » — diagnostic et réparation (v80.0)

Deux captures, deux problèmes distincts, une seule cause profonde.

| Capture | Ce qu’on voit | Ce que c’est |
| --- | --- | --- |
| Google | page blanche JSON : `{"code":"validation_failed","msg":"Unsupported provider: provider is not enabled"}` | Le fournisseur Google n’est **pas activé** dans Supabase : la navigation aboutit sur une page d’erreur du serveur, sans retour possible. |
| Mot de passe | « 5 échecs détectés : compte temporairement verrouillé pendant 5 minutes » | Le mot de passe était **bon** : le serveur l’a vérifié cinq fois avec succès. La session, elle, ne s’ouvrait pas. |

## La cause profonde, mesurée

`auth_attempts` le 13 décembre 2026, compte Propriétaire :

```
id 20  toudjingarlionelngarleje@gmail.com  réussi   11:43:10
id 19  toudjingarlionelngarleje@gmail.com  réussi   11:26:17
id 18  toudjingarlionelngarleje@gmail.com  réussi   11:25:14
id 17  toudjingarlionelngarleje@gmail.com  réussi   10:04:49
id 16  toudjingarlionelngarleje@gmail.com  réussi   08:27:36
```

Cinq **succès côté serveur**, au moment même où l’écran annonçait cinq **échecs**.
La chaîne exacte :

1. `signInWithPassword` (GoTrue) échoue — l’empreinte bcrypt de `auth.users`
   n’était pas celle du mot de passe actuel (mot de passe technique posé en v75.1) ;
2. `login_or_provision` vérifie l’empreinte **PBKDF2** en base : **succès** (d’où
   les lignes ci-dessus)… mais ne réécrivait pas l’empreinte bcrypt ;
3. la nouvelle tentative `signInWithPassword` échoue donc **encore** : aucun jeton ;
4. sans jeton, la RLS interdit la lecture de `user_profiles` : l’application voit
   un Cloud vide ;
5. elle conclut « mauvais mot de passe », incrémente le compteur, et verrouille
   au cinquième essai.

Vérifications exécutées sur la base :

| Contrôle | Résultat |
| --- | --- |
| `pbkdf2_sha256('password', sel, 1000)` du serveur vs référence Python (`hashlib`) | **identiques** — `6ed2147b…d12027` |
| `verify_pbkdf2('mot-de-passe-au-hasard', hash du Propriétaire)` | `false` (aucun mot de passe n’est accepté au hasard) |
| Empreinte stockée | `pbkdf2$120000$<sel>$<64 hex>` — format attendu par le client |

## Ce qui est corrigé

### 1. Serveur — la session s’ouvre enfin (`login_or_provision`)

Après vérification du mot de passe, si l’identité GoTrue existe déjà,
l’empreinte bcrypt est **resynchronisée** :

```sql
update auth.users
   set encrypted_password = crypt(p_password, gen_salt('bf')),
       email_confirmed_at = coalesce(email_confirmed_at, now()),
       updated_at = now()
 where id = v_uid;
```

Rien d’autre ne bouge : la vérification PBKDF2, la limite de tentatives et le
rattachement des lignes restent identiques. Migration versionnée :
[`supabase/migrations/20261122160000_session_cloud_v80.sql`](../supabase/migrations/20261122160000_session_cloud_v80.sql).

### 2. Serveur — la fiche revient avec la vérification

La réponse porte désormais `profile` (sans hash) et `cloud_state`. Si un jour
aucun jeton ne sort, l’application a tout de même de quoi ouvrir le compte — et
non un compte vide.

### 3. Application — on n’accuse plus un bon mot de passe

- `establishCloudSession` distingue **« mot de passe refusé »** de
  **« mot de passe accepté, session non ouverte »** (`session-not-opened`).
- `loginAccount` accepte la fiche renvoyée par le serveur (`serverVerified`) :
  la connexion aboutit, l’empreinte locale est réécrite avec le mot de passe
  saisi (donc la connexion suivante marche même hors ligne), et la progression
  Cloud est fusionnée.
- Le message est honnête : « Ton mot de passe est vérifié par le serveur ; la
  synchronisation Cloud reprendra d’elle-même ».
- Un échec n’est plus compté quand le serveur a vérifié le mot de passe.

### 4. Application — plus de page JSON pour Google

Le bouton « Continuer avec Google » n’apparaît **que si le serveur accepte
réellement Google** (`googleProvider.configured === true`). Sinon il n’est pas
affiché, et toute tentative programmée répond : « La connexion Google n’est pas
encore ouverte sur ce serveur. Utilise ton adresse e-mail et ton mot de passe :
ils fonctionnent. »

## Ce qui reste à faire par le propriétaire (Google uniquement)

Google ne peut pas être activé depuis le code : il faut un **client OAuth**
(identifiant + secret) créé dans Google Cloud Console, puis saisi dans Supabase
→ Authentication → Providers → Google. Guide : [`GOOGLE.md`](GOOGLE.md). Tant
que ce n’est pas fait, le bouton reste caché et la connexion par mot de passe
fonctionne — c’est le chemin livré.

## Si l’écran affiche encore « verrouillé 5 minutes »

Le verrouillage est **local au navigateur** et expire seul au bout de 5 minutes.
Après la mise à jour : recharge la page, attends la fin du compte à rebours (ou
ouvre une fenêtre privée), puis saisis ton adresse et ton mot de passe habituels.

## Preuve de bout en bout (compte de test jetable, supprimé après)

Un compte de test a été créé côté base — fiche avec un mot de passe connu, identité
GoTrue dont l’empreinte bcrypt pointait sur un **autre** mot de passe (exactement
la situation du Propriétaire), puis supprimé.

| Étape | Résultat mesuré |
| --- | --- |
| Avant l’appel : bcrypt valide l’ancien mot de passe | `true` |
| `login_or_provision('qa-session-v80@example.com', 'Test-V80-MotDePasse!')` | `{"ok": true, "uid": "11111111-…", "cloud_state": {…streakDays: 3…}}` — 39 champs dans `profile` |
| Après l’appel : bcrypt valide le mot de passe saisi | **`true`** (`$2a$06$…`) |
| Après l’appel : bcrypt valide encore l’ancien mot de passe | **`false`** |

Autrement dit : `signInWithPassword` réussit maintenant juste après la
vérification PBKDF2 — c’est ce qui manquait pour obtenir un jeton.

Nettoyage vérifié : `user_profiles` **9**, `auth.users` **9**, `account_backups`
**44**, aucune ligne du compte de test (ni fiche, ni identité, ni tentative).

## Preuves

- `tests/cloudLoginFallback.test.mjs` — 5 tests : conversion de la fiche serveur,
  refus des lignes vides, reconnaissance de la progression, migration serveur
  (bcrypt resynchronisé + fiche renvoyée), et branchement dans l’application.
- `tsc -b` sans erreur, 191 tests applicatifs + 52 Elixir, budgets 5/5.
