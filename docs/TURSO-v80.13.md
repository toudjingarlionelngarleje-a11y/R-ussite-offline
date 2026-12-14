# v80.13 — Turso comme base de données des données Cloud

> Demande : « J’ai connecté GitHub à Tursor, alors utilise Tursor comme base de
> données pour l’application. »
> Réponses retenues : **Turso** (base libSQL/SQLite), **toutes les données
> Cloud**, et **la connexion reste sur Supabase**.

## Pourquoi une fonction serveur et pas un jeton dans l’application

Le jeton Turso (`TURSO_AUTH_TOKEN`) donne un accès **total** à la base. Le mettre
dans le bundle du site ou de l’APK reviendrait à publier la base entière. La
route `api/data.mjs` le garde côté serveur, et l’application s’authentifie avec
**son jeton de session Supabase** :

1. le serveur vérifie le jeton auprès de Supabase (`GET /auth/v1/user`) ;
2. il demande à Supabase si l’appelant est Propriétaire (`POST /rest/v1/rpc/is_owner`) ;
3. il ajoute lui-même `owner_uid = <uid>` aux lectures d’un élève — un client
   trafiqué ne peut pas lire la ligne d’un autre.

Aucune suppression n’existe : les écritures sont des `insert … on conflict do
update`.

## Schéma

Une table de documents typés ([`db/turso-schema.sql`](../db/turso-schema.sql)) :

| Colonne | Rôle |
|---|---|
| `owner_uid` | propriétaire de la donnée (imposé par le serveur) |
| `kind` | type : `profile`, `session`, `note`, `flashcard_review`, `teacher_content`, `owner_settings`, `archive`, `security_log`, `error_report`, `method_session` |
| `id` | identifiant d’origine (Supabase ou appareil) |
| `email` | adresse, pour les fiches |
| `payload` | JSON complet de la donnée |
| `updated_at` | horodatage |

Index : `(owner_uid, kind)` et `(kind, updated_at)`.

## Actions de la route `POST /api/data`

| Action | Qui | Effet |
|---|---|---|
| `status` | toute session | configuration, schéma présent ou non, compteurs par type |
| `init` | Propriétaire | crée les tables (idempotent) |
| `put` / `put_many` | toute session (sa ligne) | upserts |
| `list` | toute session (ses lignes) / Propriétaire (tout) | lecture |

Réponses d’erreur nommées : `method_not_allowed` (405), `not_configured` (503,
avec `missing`), `unauthorized` (401), `owner_only` (403), `invalid_item`,
`invalid_kind`, `turso_error`.

## Dans l’application

- `src/lib/tursoCore.ts` — fonctions pures : lecture du diagnostic, messages,
  conversion fiche ↔ document, seuil `tursoCanServeProfiles`.
- `src/lib/tursoData.ts` — appels à `/api/data` avec le jeton de session ;
  sur l’APK (origine `127.0.0.1`) la route n’existe pas → état `not_available`,
  et la liste continue d’être servie par Supabase.
- `src/screens/OwnerHubScreen.tsx` — panneau **« Base de données Turso (libSQL) »**
  dans l’onglet Comptes : état réel, **Initialiser la base Turso**, **Copier les
  comptes dans Turso**. Dès que Turso contient les comptes, la liste est lue
  **depuis Turso**.

## Ce qu’il reste à faire (une seule fois)

Ajouter deux variables dans **Vercel → Project → Settings → Environment
Variables** (Production, Preview, Development) :

| Variable | Où la trouver |
|---|---|
| `TURSO_DATABASE_URL` | Turso → base → *Connect* → URL (`libsql://…`) |
| `TURSO_AUTH_TOKEN` | Turso → base → *Create token* |

Ne les collez pas dans la conversation : elles se saisissent dans Vercel. Une
fois ajoutées, redéployez (ou attendez le déploiement suivant) ; le panneau
passera de « il manque … » à « Turso est connectée (schéma 1) : 0 profil… »,
puis « Initialiser la base Turso » activera le schéma et « Copier les comptes
dans Turso » y portera les 11 fiches.

## Vérifications

- Route testée **en mémoire** : `status` sans configuration →
  `{ok:true, configured:false, missing:['TURSO_AUTH_TOKEN','TURSO_DATABASE_URL']}` ;
  `init` sans configuration → 503 `not_configured` ; `GET` → diagnostic public
  (v80.13.2) ; sans session Supabase → 401 ; le jeton Turso n’apparaît nulle
  part dans `src/`.
- `npx tsc -b` 0 erreur · `npm run build` OK · suite de tests au vert (dont
  **9 tests** `tests/tursoV8013.test.mjs`) · APK **121 / 80.13** conforme.
- APK : **3 799 374 octets**, SHA-256
  `15dfd1c488fcd099bc56e57299e609e9c2277dd8dfc39557af201cd8bf118716`, cache
  `secure-v121-1`.

## v80.13.2 — voir l’état Turso depuis n’importe quel navigateur

Deux ajouts, côté serveur uniquement (APK inchangé : **121 / 80.13**).

**1. Diagnostic public en GET.** Ouvrir simplement

```
https://reussite-offline.vercel.app/api/data
```

renvoie `{configured, has_url, has_token, url_host, missing}` : on voit donc,
sans session et sans terminal, si l’adresse est enregistrée, si le jeton l’est,
et sur quelle base on pointe. Avec `?probe=1`, la route **essaie réellement de
joindre Turso** (`select 1` + présence des tables) et renvoie
`probe:{ok, reachable, installed}` ou l’erreur classée (`unauthorized`,
`unreachable`, `turso_error`) — jamais le jeton, masqué s’il apparaissait dans
un message. Une seule sonde toutes les 30 s (cache mémoire). Aucune donnée
d’élève, aucun secret dans la réponse ; les lectures restent en `POST` avec une
session Supabase.

**2. Une seule variable suffit.** `TursoBase` — comme tout nom contenant
« turso » — peut porter l’URL **et** le jeton, séparés par un espace, une
virgule, un point-virgule ou un retour à la ligne, ou sous la forme
`libsql://…?authToken=…`. Les noms explicites (`TURSO_DATABASE_URL`,
`TURSO_AUTH_TOKEN`) restent prioritaires et sont acceptés quelle que soit la
forme de la valeur. Une URL sans schéma (`demo-x.turso.io`) est complétée en
`https://` au moment de la connexion.

**3. Message précis dans l’application.** Le panneau Propriétaire ne dit plus
seulement « il manque … » : il distingue « l’adresse est enregistrée (hôte X)
mais le jeton manque » de « le jeton est enregistré mais l’adresse manque ».

## v80.13.3 — un jeton collé « brut » est nettoyé, jamais altéré

Un jeton copié depuis Turso arrive parfois entouré de guillemets ou précédé de
`Bearer ` ; la route retire ces habillages avant de s'en servir (le secret
lui-même n'est jamais réécrit). Côté production, l'état mesuré le 22/11 :

```
{"has_url":true,"has_token":false,
 "url_host":"nova-base-toudjingarlionelngarleje-a11y.aws-ap-northeast-1.turso.io",
 "missing":["TURSO_AUTH_TOKEN"]}
```

L'URL est donc la bonne ; il ne manque que le jeton. Recommandation : le poser
dans une variable **séparée** (`TURSO_AUTH_TOKEN`), car modifier une variable
`sensitive` dans Vercel demande de ressaisir toute la valeur.

## v80.13.4 — radiographier la variable sans lire le secret

Le GET renvoie en plus `shape` : pour chaque variable dont le nom contient
« turso », le nombre de lignes, la longueur totale, et pour chaque fragment sa
classe (`url`, `token`, `opaque`, `other`) avec sa longueur — **jamais un
caractère du secret**. Cela permet de constater qu'une valeur contient bien
deux éléments (l'URL *et* le jeton) même quand la lecture par l'API est
impossible.

La détection accepte désormais aussi un jeton de format non-JWT : un fragment
long (≥ 40), opaque, sans schéma d'URL et contenant des chiffres, est pris pour
le jeton (`OPAQUE_SHAPE`).

## v80.14 — le téléphone (APK) peut enfin joindre Turso

Deux refus distincts ont été mesurés, pas devinés.

**1. « Turso n’est pas joignable » sur le téléphone.** L’APK sert l’application
depuis `http://127.0.0.1:<port>` : cette origine n’héberge aucune fonction
serveur, et `tursoEndpointAvailable()` renvoyait donc `false` — l’espace
Propriétaire affichait un refus définitif. Depuis la v80.14,
`tursoEndpointUrl()` vise **l’origine publique** de l’application
(`https://reussite-offline.vercel.app/api/data`) dès que l’origine est locale
(`127.0.0.1`, `localhost`, `0.0.0.0`, `file:`). La route répond au pré-vol
`OPTIONS` et pose `Access-Control-Allow-Origin: *` — l’authentification reste
un `Authorization: Bearer <jeton Supabase>`, donc sans session valide la route
répond 401 : le CORS n’ouvre aucune donnée.

**2. `permission denied for table user_profiles`.** Le journal
`client_cloud_reports` (version 80.13, appareil Android) a enregistré ce refus
quelques minutes après une connexion réussie du Propriétaire. Cause : la lecture
des fiches partait **avant** que supabase-js ait restauré la session depuis le
stockage local ; la requête arrivait en rôle `anon`, à qui la table n’est pas
accordée. Correctifs :

- `ensureCloudSession()` attend explicitement la session avant la première
  lecture Propriétaire (`fetchOwnerCloudSnapshot`) ;
- un refus d’autorisation (`42501`, « permission denied », « row-level
  security ») déclenche **un** rafraîchissement de jeton puis **un seul** rejeu
  (`owner_cloud_users()` comme lecture directe) ;
- à défaut, le message devient `CLOUD_SESSION_HINT` (« Session Cloud absente ou
  expirée : reconnecte-toi… ») au lieu d’une table vide.

**Livraison** : APK **122 / 80.14**, 3 799 374 octets, SHA-256
`e471c2f1da26c2fb92fb9ea2c4b8cc8555152b13e175c01efb9e23a94e3b5520`, cache
`secure-v122-1`, signature v2 + v3, 95 fichiers web embarqués.
