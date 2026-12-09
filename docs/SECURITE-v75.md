# Nova Éducation — Sécurité v75.0 : les 20 protections demandées, avec leur test

Date : 22 novembre 2026 · Projet Supabase : `bfccjtyaoiubvlpflyee` · APK 78 / 75.0

Chaque point indique **ce qui a été fait**, **où c'est vérifiable** et **le test réel** exécuté
(migration SQL rejouable : `supabase/migrations/20261122090000_securite_v75_rls_et_authentification.sql`).

---

## 1. Vraie connexion (plus de vérification dans le navigateur)

| | |
|---|---|
| **Avant** | Le navigateur téléchargeait `user_profiles` avec la clé publique et comparait lui-même l'empreinte du mot de passe. |
| **Après** | `establishCloudSession()` ouvre une session **signée** : GoTrue (`signInWithPassword`, bcrypt serveur) ou, pour les comptes antérieurs, la fonction SQL `login_or_provision` qui vérifie l'empreinte **dans la base** puis crée l'identité. Le profil Cloud n'est lu qu'avec le JWT en place. |
| **Test** | `securityV75` vérifie que `establishCloudSession(...)` est appelé **avant** `fetchCloudAccountBundleByEmail(...)` dans `AppContext.tsx` (61/61 tests verts). SQL : `login_or_provision('QA-SEC@example.com','MotDePasse123') → {"ok":true,"uid":"f3c5da62…"}`, puis `auth.users` = 1 compte, `email_confirmed_at` renseigné, `encrypted_password` commence par `$2a$` (bcrypt), 1 ligne `auth.identities`. |

## 2. Mots de passe chiffrés (hachés + sel, jamais en clair)

- Empreinte locale : `pbkdf2$120000$<sel 128 bits>$<dérivé 256 bits>` (`hashPasswordPBKDF2`, WebCrypto).
- Serveur : **bcrypt** (GoTrue) pour les nouveaux comptes ; vérification PBKDF2 en PL/pgSQL
  (`verify_pbkdf2`) pour les comptes historiques, jamais exposée au client (`revoke all … from anon, authenticated`).
- **Tests** : empreinte au bon format, mot de passe absent de l'empreinte, sel aléatoire
  (deux hachages du même mot de passe différents), bon mot de passe accepté, mauvais refusé.
  SQL : `verify_pbkdf2('MotDePasse123', 'pbkdf2$120000$…') → true` ; avec `'mauvais'` → `false`.

## 3. Aucune clé secrète dans le navigateur ni dans l'APK

- Seule la clé **publique** (`anon`) est publiée : c'est son rôle, et elle ne donne plus accès à rien
  sans JWT depuis la v75.0.
- Recherche : `grep -rn 'SERVICE_ROLE\|service_role_key' src public scripts --exclude-dir=data` → **aucun résultat**.
- `npm run build` analysé : aucun jeton privé, aucune sourcemap.

## 4. Chaque utilisateur ne voit que ses données (RLS par propriétaire)

- Colonne `owner_uid uuid default auth.uid()` sur les 9 tables personnelles, **politiques**
  `owner_uid = auth.uid()` (select/insert/update/delete), `FORCE ROW LEVEL SECURITY` sur **toutes**
  les tables publiques, anciennes politiques `USING true` supprimées, `REVOKE` de
  `SELECT/INSERT/UPDATE/DELETE` pour `anon`.
- Les **5 politiques `USING (true)` restantes** sont volontaires et **en lecture seule** sur du contenu
  public : `app_owner_settings` (annonce globale), `catalog_releases`, `class_levels_catalog`,
  `premium_prices` (tarifs publics) et `teacher_contents` (contenus publiés par les enseignants).
  Aucune d’elles n’autorise une écriture.
- **Tests SQL réels** :
  - `has_table_privilege('anon','public.user_profiles','select')` → **false** ; idem `payment_orders`,
    `account_backups` ; `catalog_releases` → **true** (catalogue public, non personnel).
  - Session simulée du compte A : `select count(*) from user_profiles` → **1**, `bool_and(id='sec-qa-1')` → **true**
    (le compte B est invisible).
  - `update … where id='sec-qa-2'` (compte B) → **0 ligne** ; sa propre ligne → **1 ligne**.

## 5. HTTPS partout

- `https://` imposé : `vercel.json` (`Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`,
  `upgrade-insecure-requests`), contrôle `isTrustedSupabaseUrl` (seuls les hôtes `*.supabase.co` en HTTPS sont acceptés).
- **Test** : `securityV75` vérifie HSTS + `upgrade-insecure-requests` dans les en-têtes globaux.

## 6. Validation côté serveur des formulaires

- Contraintes PostgreSQL : `user_profiles_email_format`, `user_profiles_name_len` (2–80),
  `daily_minutes` (1–1440), `target_score` (0–100) ; e-mail et longueur aussi validés côté client
  (`isValidAccountEmail`) et par GoTrue (mot de passe ≥ 8 caractères).
- **Test** : la migration contient les 4 contraintes (vérifié) ; `isValidAccountEmail('etudiant@')` → false,
  `'etudiant @domaine.td'` → false, `'etudiant@domaine.td'` → true.

## 7. XSS

- Aucun `dangerouslySetInnerHTML` ni `innerHTML =` dans `src/components` et `src/screens` (test automatique).
- CSP stricte : `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- Le contenu pédagogique reste du texte rendu par React (échappé par défaut).

## 8. Injection SQL

- Aucune requête SQL concaténée : le client passe par PostgREST (requêtes paramétrées) ; les fonctions
  `SECURITY DEFINER` du projet utilisent des paramètres typés (`p_email text`, `p_password text`).
- Les anciennes politiques laissaient modifier **toutes** les lignes : c'était la vraie faille, corrigée au point 4.

## 9. Limitation des tentatives de connexion

- Table `auth_attempts` (inaccessible au client) : **8 échecs maximum par adresse sur 10 minutes**,
  puis `{"ok":false,"error":"rate_limited","retryAfterSec":600}`.
- GoTrue applique en plus sa propre limite ; le client conserve son verrouillage local anti-bruteforce.
- **Test** : la fonction contient le comptage `not a.succeeded … interval '10 minutes'` et le seuil `v_failures >= 8`
  (vérifié automatiquement) ; les tentatives sont enregistrées à chaque appel (succès/échec).

## 10. CSRF

- L'application **n'utilise aucun cookie d'authentification** : le jeton est un en-tête `Authorization: Bearer`
  géré par supabase-js → un site tiers ne peut pas le rejouer (pas de `SameSite` à contourner).
- Les écritures passent par la RLS (le JWT identifie l'auteur) : aucune action privilégiée n'est déclenchée par un simple `GET`.

## 11. Cookies sécurisés

- Aucun cookie applicatif n'est créé (stockage IndexedDB/localStorage sur l'appareil) ; les cookies Supabase
  éventuels sont `Secure` + `SameSite` par défaut. `frame-ancestors 'none'` et `X-Frame-Options: DENY` ajoutés
  contre le clickjacking.

## 12. Liens de réinitialisation qui expirent

- `sendCloudPasswordReset()` → `resetPasswordForEmail` (lien **valable 1 heure**, **usage unique**),
  redirection limitée à `https://reussite-offline.vercel.app/?reset=1` (liste blanche Supabase).
- Nouveau panneau « Mot de passe oublié ? » (aucune indication sur l'existence du compte).
- **Test** : `hasPasswordResetParams('?reset=1')` → true, `'?tab=login'` → false ; e-mail invalide refusé ;
  `minLength={8}` et mention « expire dans 1 heure » présents.

## 13. Téléversements limités

- Import de cours : **2 Mo maximum**, extensions `.txt/.md/.csv` uniquement, analyse antivirus
  (taille, extension exécutable, caractères RLO, octets magiques PE/ELF/Mach-O, EICAR, XSS, SHA-256).
- **Test** : fichier de 11 Mo → refusé (`AV-FILE-SIZE`) ; `cours.txt.exe` → refusé ; fichier illisible → signalé sans plantage.

## 14. Espace administrateur verrouillé côté serveur

- Le rôle ne vient plus du profil envoyé par le client : `app_owners` (table inaccessible) + `is_owner()`
  (SECURITY DEFINER). Trigger `guard_profile_privileges` : toute modification de `role`, `plan`,
  `premium_*`, `owner_permissions` ou `owner_uid` par un non-propriétaire lève une erreur ; à l'insertion,
  ces champs sont **forcés** à `user` / `gratuit` / `null`.
- **Test** : `update user_profiles set role='admin' …` exécuté en tant qu'utilisateur connecté →
  `ERROR P0001: Modification de privilèges refusée par la sécurité serveur`.

## 15. Prix revérifiés côté serveur

- Table `premium_prices` (1 500 / 6 000 / 72 000 FCFA) + trigger `guard_payment_order` : montant non conforme
  → erreur ; statut/`owner_note`/`reviewed_at`/`owner_uid` **forcés** côté base pour un non-propriétaire.
- **Test** : insertion `mois` à **100 FCFA** → `ERROR P0001: Montant non conforme : attendu 6000 FCFA pour la formule mois` ;
  insertion à **6 000 FCFA** avec `status='valide'` → enregistrée avec `status='en_attente'` et `owner_uid` du compte.

## 16. Mode debug désactivé en production

- `vite.config.ts` : `esbuild.drop = ['console','debugger']`, `sourcemap: false`, `legalComments: 'none'`.
- **Test** : `dist/` contient **0** fichier `.map` et **0** `console.*` dans le bundle principal ; `tsc` sans erreur.

## 17. Paquets à risque mis à jour

- `npm audit` (prod **et** complet) : **0 vulnérabilité** ; `@supabase/supabase-js`, `vite`, `react`, `typescript`
  à jour dans les versions utilisées. `npm audit` est rejoué à chaque livraison.

## 18. Paquets inutiles supprimés

- Vérification : `tailwindcss`, `postcss` et `autoprefixer` **sont réellement utilisés**
  (`src/index.css` → `@tailwind base/components/utilities`, `postcss.config.js`, `tailwind.config.js`) : **conservés**
  (les retirer casserait tout le style). Aucune dépendance de production superflue détectée
  (`react`, `react-dom`, `@supabase/supabase-js`, `lucide-react` uniquement).

## 19. Historique Git analysé

- `git log --all -S "service_role"` → 3 commits, uniquement du **contenu pédagogique** (cours de sécurité).
- `git grep` sur toutes les révisions : **aucun** JWT (`eyJhbGciOi…`), aucune clé privée, aucun `.env` versionné
  (seul `.env.example` avec un placeholder).
- **Clé de signature** `android/keystore/reussite-offline.jks` : présente dans l'historique depuis le commit
  `28bf694` (v50.0). Elle est **retirée du suivi** (`.gitignore` + `git rm --cached`) et son mot de passe est
  **changé**. ⚠️ Elle reste techniquement dans les anciens commits : réécrire l'historique (`git filter-repo`)
  exigerait un `push --force` qui invaliderait tous les clones. Recommandation : garder cet historique privé
  ou prévoir une rotation de clé à la prochaine rupture majeure (une nouvelle clé impose une réinstallation).

## 20. Clés fuitées remplacées

| Secret | État |
|---|---|
| Mot de passe du keystore (dans le script public) | **Changé** (`keytool -storepasswd`), lu désormais par `REUSSITE_KEYSTORE_PASSWORD` ou `android/keystore/keystore.pass` (ignoré par Git). Le script **refuse** de signer si la clé est suivie par Git (`git ls-files --error-unmatch`). |
| Keystore `.jks` | **Sorti du dépôt** ; certificat inchangé (empreinte SHA-256 `1D:68:00:18:…:8A:D0`) → les mises à jour s'installent par-dessus. |
| Clé `anon` | Publique par conception ; elle ne permet plus la moindre lecture sans JWT (point 4). |
| Clé `service_role` | **Jamais présente** dans le code livré (vérifié automatiquement). |

**Preuve de signature** : APK 78 reconstruit **après** le changement de mot de passe →
`apksigner verify` : *Verified using v2 scheme: true, v3 scheme: true* — SHA-256
`6a1de080253960e6db3e9755a537a64a6d1e1a15ed044084f23704f1a19f628e`, 3 672 308 octets.

---

## Batterie de tests (rejouée avant livraison)

| Suite | Résultat |
|---|---|
| `securityV75` (sécurité, 20 protections) | **61 réussites / 0 échec** |
| `testV75` (textes d'ouverture + version) | 30 / 0 |
| `testV74` (consentement, politique) | 108 / 0 |
| `testV73` (comptes existants) | 24 / 0 |
| `testV72` (hors ligne, cours) | 36 / 0 |
| `testV71` (discours) | 32 / 0 |
| `testV70Loading` | 17 / 0 |
| `testV69Brand` | 22 / 0 |
| `testV68` (pont micro) | 27 / 0 |
| `smokeV68` (autorisations) | 10 / 0 |
| `smokeV68App` (démarrage) | 0 erreur |
| `smokeV74` (inscription immédiate) | 29 / 0 |
| `qaRegister` (parcours réel) | écran suivant en 194 ms, aucun message d'erreur |
| `npm audit` | 0 vulnérabilité |
| `tsc --noEmit` | 0 erreur |

## Risques résiduels assumés

1. **Historique Git** : le keystore reste dans les anciens commits (voir point 19) ; le mot de passe, lui, ne sert plus.
2. **Comptes sans identité Cloud** : un compte créé hors ligne obtient son identité Cloud à la première connexion en ligne
   (vérification serveur du mot de passe) ; en attendant, il fonctionne normalement sur l'appareil.
3. **Copie locale du profil** : l'appareil garde l'empreinte PBKDF2 dans IndexedDB (protection de l'appareil, pas du serveur).
