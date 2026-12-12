# `account_service` — service de réconciliation des comptes (v78.0)

Service Elixir/OTP **sans dépendance Hex** : il reçoit des exports de sauvegarde
(`account-audit-1`), les audite, les rapproche du Cloud et met en file les
demandes de réinsertion, avec reprises et supervision. L’application reste hors
ligne d’abord ; le service n’est jamais un prérequis.

```
lib/
├── account_service.ex              configuration par environnement
├── account_service/
│   ├── application.ex              arbre de supervision (file + serveur)
│   ├── auth.ex                     jeton porteur, comparaison en temps constant
│   ├── http.ex                     serveur TCP :gen_tcp (aucune dépendance)
│   ├── queue.ex                    file fiable : idempotence, reprises, abandon
│   ├── rate_limit.ex               quota 60 req/min par IP (ETS)
│   ├── router.ex                   routes /health, /v1/audit, /v1/reconcile,
│   │                               /v1/restore, /v1/jobs (logique pure)
│   └── pusher/
│       ├── memory.ex               mode démonstration / tests
│       └── supabase.ex             PostgREST, écriture idempotente
test/                               23 tests ExUnit
config/                             configuration statique + runtime
Dockerfile, fly.toml, test.sh       industrialisation
```

Le noyau d’audit (`AccountAudit`) n’est **pas dupliqué** : `mix.exs` ajoute
`../../tools/account_audit/lib` aux chemins de compilation, donc l’outil en
ligne de commande et le service exécutent exactement la même règle.

## Démarrage

```bash
export SERVICE_TOKEN="$(openssl rand -hex 24)"
cd services/account_service
mix run --no-halt                    # ou : npm run service:run (depuis la racine)
curl -s localhost:8080/health | jq
```

Sans Supabase configuré, la file reste en mémoire (mode démonstration).

## Tests

```bash
npm run service:test                 # depuis la racine — elixirc + ExUnit
cd services/account_service && mix test
```

## Routes

| Méthode | Chemin | Auth |
| --- | --- | --- |
| `GET` | `/health` | publique |
| `POST` | `/v1/audit` | jeton |
| `POST` | `/v1/reconcile` | jeton |
| `POST` | `/v1/restore` | jeton (`dryRun` possible) |
| `GET` | `/v1/jobs?status=` | jeton |
| `GET` | `/v1/jobs/:id` | jeton |

Documentation complète, déploiement Fly.io/Render et limites : `docs/SERVICE-COMPTES-v78.0.md`.

## Règles non négociables

1. Aucun mot de passe, aucune empreinte, aucun jeton d’élève ne transite ni n’est
   stocké : la demande décrit l’adresse, un état et un profil public.
2. Aucun secret dans le dépôt : `SERVICE_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`
   viennent de l’environnement et ne sont jamais journalisés.
3. Aucune écriture SQL concaténée : PostgREST en JSON, table unique.
4. Le service refuse de démarrer sans `SERVICE_TOKEN` valide (≥ 24 caractères).
5. L’échec est visible : `dead` dans la file et dans Supabase, jamais silencieux.
