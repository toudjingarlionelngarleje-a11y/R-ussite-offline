# v80.11 — « Pourquoi l’espace des comptes est encore vide ? »

> Capture du 14/12 19:14 — onglet **Comptes & Rôles Cloud** : la carte
> « Gestionnaire des Comptes & Rôles (Supabase Live) » affichait ses en-têtes
> (`UTILISATEUR · RÔLE · PLAN · SÉRIE · ACTIONS PROPRIÉTAIRE`) mais **aucune
> ligne**, alors que la base contenait 11 fiches.

## Ce qui s’est réellement passé

Deux défauts distincts, mesurés, et **aucun des deux n’était un problème de
données** : les 11 comptes étaient bien dans le Cloud.

### 1. La lecture aveugle : zéro ligne *sans erreur*

`fetchOwnerCloudSnapshot()` lisait `public.user_profiles` avec la clé publique.
La politique RLS de cette table est :

```sql
(owner_uid = auth.uid()) OR is_owner()
```

Sans jeton de session valide, `auth.uid()` vaut `NULL` et `is_owner()` est faux.
PostgREST ne renvoie donc **pas d’erreur** — il renvoie **zéro ligne**. Le code
ignorait en plus `usersRes.error`, si bien que l’écran ne pouvait pas distinguer
« le Cloud est vide » de « je n’ai pas le droit de lire ». La table restait vide,
sans un mot.

### 2. L’inventaire échouait sur un privilège inexistant

La vue `cloud_account_roster` (v80.6) était déclarée `security_invoker = true`
tout en lisant `auth.users` pour calculer `a_identite`. Or :

```sql
select * from information_schema.role_table_grants
 where table_schema = 'auth' and table_name = 'users'
   and grantee in ('anon','authenticated');   -- → 0 ligne
```

`anon` et `authenticated` n’ont **aucun** privilège sur `auth.users` : la vue
échouait sur `42501 permission denied for table users` pour **tout le monde**, y
compris le Propriétaire. C’est ce qui rendait l’inventaire Stockage inutilisable.

## Corrections (migration `20261122230000_owner_console_v80_11.sql`)

1. **Vue recréée sans `security_invoker`**, avec un filtrage explicite :

   ```sql
   where public.is_owner() or p.owner_uid = auth.uid()
   ```

   Le Propriétaire voit tout, un élève voit sa fiche, un visiteur sans session ne
   voit **rien**.

2. **Console Propriétaire `owner_console(p_email, p_password, p_action, …)`** —
   `security definer`, réservée au compte déclaré dans `app_owners` :

   | Action | Effet |
   |---|---|
   | `list` | renvoie toutes les fiches (rôle, plan, série, identité, empreinte présente, taille d’état) |
   | `set_role` | `user` / `teacher` / `admin` — le compte Fondateur est **protégé** |
   | `set_plan` | `gratuit` / `premium` (avec `premium_since`) |

   Le mot de passe est vérifié par `verify_password_hash` (PBKDF2 **ou** bcrypt,
   exactement la même fonction que la connexion). Aucune session n’est requise —
   c’est le point qui débloquait la situation.

3. **Traçabilité et anti-force brute** : chaque échec compte dans
   `auth_attempts` (10 tentatives par 10 minutes → `rate_limited`), et chaque
   appel abouti écrit une ligne dans la nouvelle table `owner_console_events`
   (`email`, `action`, `cible`, `résultat`) — **ni mot de passe, ni secret, ni
   donnée d’élève**. RLS active, `anon`/`authenticated` révoqués.

4. **La lecture automatique ne se tait plus** : `fetchOwnerCloudSnapshot()`
   remonte `usersRes.error.message` (`ok: false` + `errorMessage`) et envoie un
   incident `owner-users` lisible dans `client_cloud_reports`.

## Côté application

- `src/lib/ownerConsole.ts` — fonctions **pures** : lecture tolérante du rapport,
  messages d’erreur exacts, résumé de la liste.
- `src/lib/ownerConsoleRun.ts` — appel RPC, délai 30 s, codes traduits
  (`invalid_credentials`, `not_owner`, `rate_limited`, `owner_protected`,
  `timeout`, `network`, `not_installed`).
- `src/screens/OwnerHubScreen.tsx` — la carte affiche désormais :
  - un bandeau **« La liste automatique est vide alors que le Cloud contient des
    comptes »** avec le détail de l’erreur ;
  - un champ **Mot de passe Propriétaire** (jamais stocké : état d’écran) et le
    bouton **« Déverrouiller la liste »** ;
  - la liste réelle, avec le résumé (« 11 comptes dans le Cloud · 9 avec des
    données · 2 sans identifiant Cloud ») ;
  - les actions rôle/plan passent par la console quand elle est déverrouillée,
    donc elles aboutissent même sans session.

## Vérifications exécutées

| Contrôle | Résultat |
|---|---|
| `owner_console` avec un mauvais mot de passe | `{"ok": false, "error": "invalid_credentials"}` — rien lu, rien modifié |
| `select count(*) from cloud_account_roster` **sans session** | **0 ligne** (filtrage correct, aucune fuite) |
| `npx tsc -b` | 0 erreur |
| `npm run build` | OK (100 fichiers précachés) |
| `npm test` | suite complète au vert, dont 11 tests dédiés |
| `npm run apk:verify` | APK **versionCode 119 / versionName 80.11**, v2 + v3 |

APK : **3 795 278 octets**, SHA-256
`3f96305b141ad16e77aad2347479572f3b62407b4d110678b04d9eda8977a726`, cache
`secure-v119-1`.

## Liens

- Page d’installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-119.apk>
- Empreinte : <https://reussite-offline.vercel.app/get/reussite-offline.apk.sha256>
