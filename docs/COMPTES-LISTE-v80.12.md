# v80.12 — la liste des comptes s’ouvre **sans mot de passe**

> Demande : « Enlève le truc de mot de passe pour accéder à la liste des comptes. »

## Ce qui a été mesuré avant de coder

Le journal serveur `client_cloud_reports` (mis en place en v80.9) contenait, pour
l’appareil du Propriétaire en v80.11 :

| Étape | Code | Version |
|---|---|---|
| `owner-users` | `TypeError: Failed to fetch` | 80.11 |
| `owner-console` | `network: TypeError: Failed to fetch` | 80.11 |

Conclusion factuelle : **le problème était le chemin réseau**, pas la RLS ni les
données. Le client passait **d’abord** par le proxy `/api/supabase` ; quand ce
chemin tombait (`Failed to fetch`), l’écran n’avait plus rien à afficher — et la
console par mot de passe échouait de la même façon, ce qui explique qu’elle ne
débloquait rien.

## Corrections

### 1. Le Cloud part **en direct**, le proxy devient un secours

- `getSupabaseRequestBase()` renvoie désormais l’URL du projet Supabase.
- `fetchWithProxyFallback()` : la requête part en direct ; **si le réseau lâche**,
  elle est rejouée **une fois** via le proxy (`proxyFallbackUrl()`).
- Le comportement historique est conservé quand l’adresse configurée *est* le
  proxy (`VITE_SUPABASE_PROXY_URL`) : une réponse 429/5xx est rejouée en direct,
  un refus de sécurité (400/401/403) n’est jamais contourné.

### 2. Plus aucun mot de passe dans l’interface

- `public.owner_cloud_users()` — `security definer`, **exige `is_owner()`**
  (session courante) : renvoie les fiches (rôle, plan, série, identité, empreinte
  présente, taille d’état) en **une** requête, sinon
  `{"ok": false, "error": "session_required"}`.
- `public.owner_update_user(p_target_id, p_role, p_plan)` — même garde, applique
  le changement, **protège le compte Fondateur** (`owner_protected`) et journalise
  dans `owner_console_events` (adresse, action, cible, résultat — aucun secret).
- `public.owner_console(...)` (console par mot de passe de la v80.11) est
  **supprimée** : plus de champ dans l’application, plus de point d’appel anonyme.
- Les deux fonctions sont révoquées pour `public` et accordées à `authenticated`
  uniquement.

### 3. L’écran ne montre plus jamais une table vide muette

- Lecture automatique de la liste dès l’ouverture de l’onglet et à chaque
  « Rafraîchir » (les deux sources : liste serveur + instantané Cloud).
- Si la lecture échoue, un bandeau dit **pourquoi** (session à rouvrir, refus,
  réseau) avec le détail serveur et un bouton **« Réessayer la lecture »**.
- Plus de champ `type="password"` dans cet écran (vérifié par test).

## Vérifications exécutées en base

| Contrôle | Résultat |
|---|---|
| `owner_cloud_users()` **sans session** | `{"ok": false, "error": "session_required"}` |
| `owner_console(...)` après migration | **fonction absente** (0 dans `pg_proc`) |
| `owner_cloud_users` / `owner_update_user` présentes | 1 et 1 |
| Droits | `revoke ... from public`, `grant ... to authenticated` |

## Contrôles dépôt

- `npx tsc -b` : 0 erreur.
- `npm run build` : OK (100 fichiers précachés).
- `npm test` : suite complète au vert, dont **8 tests** dédiés
  (`tests/ownerCloudUsersV8012.test.mjs`).
- `npm run apk:verify` : APK **versionCode 120 / versionName 80.12**, v2 + v3,
  **3 795 278 octets**, SHA-256
  `85bb7271f6ea60433d236ab5cbe1f46b01d37f0d96e587834267506714d15d15`, cache
  `secure-v120-1`.

## Liens

- Page d’installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-120.apk>
- Empreinte : <https://reussite-offline.vercel.app/get/reussite-offline.apk.sha256>
