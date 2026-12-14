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
  `init` sans configuration → 503 `not_configured` ; `GET` → 405 ; sans session
  Supabase → 401 ; le jeton Turso n’apparaît nulle part dans `src/`.
- `npx tsc -b` 0 erreur · `npm run build` OK · suite de tests au vert (dont
  **9 tests** `tests/tursoV8013.test.mjs`) · APK **121 / 80.13** conforme.
- APK : **3 799 374 octets**, SHA-256
  `15dfd1c488fcd099bc56e57299e609e9c2277dd8dfc39557af201cd8bf118716`, cache
  `secure-v121-1`.
