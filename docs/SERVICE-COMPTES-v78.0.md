# Service de comptes — v78.0

> **Ce que c’est** : un petit service Elixir/OTP, sans dépendance Hex, qui reçoit
> les demandes de réinsertion de comptes d’une application **hors ligne d’abord**,
> les met dans une file fiable, les réessaie en cas d’échec et les enregistre
> dans Supabase. L’application continue de fonctionner sans lui.

| Élément | Valeur |
| --- | --- |
| Application OTP | `account_service` 1.0.0 |
| API | `v1` (HTTP/1.1, JSON) |
| Port | `PORT` (défaut `8080`) |
| Dépendances | **aucune** (Elixir + OTP : `:logger`, `:inets`, `:public_key`) |
| Table écrite | `public.account_restore_requests` |
| Tests | 23 (dont 6 sur de vraies sockets TCP) |
| Code | `services/account_service/` |

---

## 1. Pourquoi ce service, et ce qu’il ne fait pas

L’application est hors ligne d’abord : un élève peut créer un compte, travailler
et progresser **sans réseau**. Le service n’est donc jamais un prérequis.

Il répond à une seule question, côté serveur : *quelles demandes de réinsertion
existent, où en sont-elles, et lesquelles ont échoué ?*

**Le service ne fait jamais :**

- ❌ créer un compte à la place de l’application ;
- ❌ recevoir, stocker, hacher ou journaliser un mot de passe ;
- ❌ renvoyer un secret, une empreinte ou un jeton d’élève ;
- ❌ modifier la progression d’un élève ;
- ❌ exiger une connexion pour que l’application démarre.

**Il fait :** valider un jeton de service, auditer un export, rapprocher appareil
et Cloud, enregistrer des demandes idempotentes, réessayer avec un recul
exponentiel, exposer l’état de la file. L’exécution réelle — la création du
compte avec le mot de passe que seul l’appareil possède — reste **locale à
l’application**.

```
┌──────────────┐   export account-audit-1    ┌────────────────────┐
│ Application  │ ──────────────────────────► │  Service comptes   │
│ (hors ligne) │   POST /v1/restore          │  Elixir / OTP      │
│              │ ◄────────────────────────── │                    │
└──────┬───────┘   { enqueued, planned }     └─────────┬──────────┘
       │                                               │ PostgREST
       │ exécute la réinsertion                        │ (service_role)
       │ avec le secret LOCAL                          ▼
       │                                     ┌────────────────────┐
       └───────────────────────────────────► │ Supabase           │
                                             │ account_restore_   │
                                             │ requests           │
                                             └────────────────────┘
```

---

## 2. Démarrage local

```bash
# 1. le jeton : 24 caractères minimum (48 recommandés)
export SERVICE_TOKEN="$(openssl rand -hex 24)"

# 2. Supabase est facultatif : sans ces deux variables, le service utilise une
#    file en mémoire (mode démonstration, aucun réseau sortant)
export SUPABASE_URL="https://bfccjtyaoiubvlpflyee.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="…"   # jamais commitée

# 3. lancement (Mix)
cd services/account_service && mix run --no-halt

#    ou, sans Mix (Elixir seul) :
#    cd services/account_service && ./test.sh   # vérifie d’abord les tests
```

Vérification immédiate :

```bash
curl -s http://127.0.0.1:8080/health | jq
```

```json
{
  "status": "ok",
  "service": "account_service",
  "version": "1.0.0",
  "api": "v1",
  "supabase_configured": true,
  "queue": { "total": 0, "pending": 0, "running": 0, "retry": 0, "done": 0, "dead": 0 },
  "time": "2026-11-22T10:00:00Z"
}
```

---

## 3. API `v1`

Toutes les routes sauf `/health` exigent :

```
Authorization: Bearer $SERVICE_TOKEN
```

| Méthode | Chemin | Rôle |
| --- | --- | --- |
| `GET` | `/health` | état public : version, Supabase configuré, compteurs de file |
| `POST` | `/v1/audit` | audit d’un export de sauvegarde (`account-audit-1`) |
| `POST` | `/v1/reconcile` | rapprochement appareil ↔ Cloud |
| `POST` | `/v1/restore` | met en file les comptes à réinsérer (`dryRun` possible) |
| `GET` | `/v1/jobs` | demandes, filtre `?status=pending\|running\|retry\|done\|dead` |
| `GET` | `/v1/jobs/:id` | état détaillé d’une demande |

Réponses d’erreur : `400` (JSON invalide, champ manquant), `401` (jeton absent
ou faux), `404`, `405`, `408` (lecture trop lente), `411` (`transfer-encoding`),
`413` (corps > 512 Ko), `429` (plus de 60 requêtes/minute par IP), `500`, `503`
(`SERVICE_TOKEN` absent côté serveur).

### 3.1 Auditer un export

```bash
jq '{export: .}' sauvegarde-comptes.json > corps.json

curl -s -X POST http://127.0.0.1:8080/v1/audit \
  -H "authorization: Bearer $SERVICE_TOKEN" \
  -H "content-type: application/json" \
  --data-binary @corps.json | jq '.resume, .anomalies'
```

### 3.2 Rapprocher appareil et Cloud

```bash
jq -n --slurpfile d export-appareil.json --slurpfile c export-cloud.json \
  '{device: $d[0], cloud: $c[0]}' > corps.json

curl -s -X POST http://127.0.0.1:8080/v1/reconcile \
  -H "authorization: Bearer $SERVICE_TOKEN" \
  -H "content-type: application/json" \
  --data-binary @corps.json | jq
```

```json
{
  "a_reinserer": ["issouf@example.com"],
  "orphelins_cloud": ["mariam@example.com"],
  "divergences": [],
  "resume": { "a_reinserer": 1, "orphelins_cloud": 1, "divergences": 0, "accord": false },
  "ok": false
}
```

### 3.3 Enregistrer les demandes

```bash
# simulation : rien n’est écrit, mais le plan est renvoyé dans "planned"
curl -s -X POST http://127.0.0.1:8080/v1/restore \
  -H "authorization: Bearer $SERVICE_TOKEN" \
  -H "content-type: application/json" \
  -d '{"device": {...}, "dryRun": true}' | jq '.planned'

# réel
curl -s -X POST http://127.0.0.1:8080/v1/restore \
  -H "authorization: Bearer $SERVICE_TOKEN" \
  -H "content-type: application/json" \
  --data-binary @corps.json | jq '.enqueued, .already_queued'
```

```json
{ "enqueued": [{ "email": "issouf@example.com", "id": "job-1-4f2a9c1b7d3e" }],
  "already_queued": [] }
```

Une même adresse ne crée jamais deux demandes : le second appel renvoie
`already_queued` avec l’identifiant existant (**idempotence**).

### 3.4 Suivre la file

```bash
curl -s "http://127.0.0.1:8080/v1/jobs?status=dead" \
  -H "authorization: Bearer $SERVICE_TOKEN" | jq '.jobs[] | {email, attempts, last_error}'

curl -s http://127.0.0.1:8080/v1/jobs/job-1-4f2a9c1b7d3e \
  -H "authorization: Bearer $SERVICE_TOKEN" | jq '.job'
```

`status` : `pending` → `running` → `done`, ou `retry` (reprise programmée) et
`dead` (abandon après 5 tentatives : 1 s, 2 s, 4 s, 8 s, 16 s, plafond 60 s).

---

## 4. Ce qui est écrit dans Supabase

Migration appliquée le 22/11/2026 (`account_restore_requests_service_v78`) :

```sql
create table public.account_restore_requests (
  email        text primary key,
  status       text not null default 'pending'
               check (status in ('pending','retry','running','done','dead')),
  source       text not null default 'service',
  attempts     integer not null default 0 check (attempts >= 0),
  snapshot     jsonb not null default '{}'::jsonb,
  requested_at timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.account_restore_requests enable row level security;
revoke all on table public.account_restore_requests from anon, authenticated;
```

Aucune politique RLS n’est créée : **seul le service** (clé `service_role`)
accède à la table. Un élève ne peut ni la lire ni y écrire.

`snapshot` est filtré par liste blanche (`name`, `plan`, `study_level`,
`exam_id`, `exam_date`, `current_level`, `daily_minutes`, `target_score`,
`created_at`, `onboarding_completed`, `cloud_status`, `password_present`,
`requested_at`…) et ne contient que des valeurs scalaires. Toute clé inconnue —
`password_hash`, `passwordHash`, `googleSub`, jetons — est **supprimée avant
l’envoi** ; les tests le vérifient.

---

## 5. Déploiement

### 5.1 Fly.io

```bash
fly launch --no-deploy --copy-config --name reussite-account-service

fly secrets set SERVICE_TOKEN="$(openssl rand -hex 24)"
fly secrets set SUPABASE_URL="https://bfccjtyaoiubvlpflyee.supabase.co"
fly secrets set SUPABASE_SERVICE_ROLE_KEY="…"

# depuis la racine du dépôt (le service partage tools/account_audit/lib)
fly deploy --config services/account_service/fly.toml \
           --dockerfile services/account_service/Dockerfile

fly logs
curl -s https://reussite-account-service.fly.dev/health | jq
```

`fly.toml` fixe `min_machines_running = 1` et `auto_stop_machines = false` : la
file étant en mémoire, une machine endormie perdrait les demandes en cours.
La vérification de santé est `GET /health` toutes les 30 s.

### 5.2 Docker / Render / VPS

```bash
docker build -f services/account_service/Dockerfile -t reussite/account-service:1.0.0 .

docker run --rm -p 8080:8080 \
  -e SERVICE_TOKEN="$SERVICE_TOKEN" \
  -e SUPABASE_URL="$SUPABASE_URL" \
  -e SUPABASE_SERVICE_ROLE_KEY="$SUPABASE_SERVICE_ROLE_KEY" \
  reussite/account-service:1.0.0
```

Sur Render : *Web Service* → Dockerfile `services/account_service/Dockerfile`,
contexte = racine du dépôt, santé `/health`, variables ci-dessus (marquées
secrètes). Toute plateforme qui sait lancer un conteneur convient.

### 5.3 Variables

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `SERVICE_TOKEN` | **oui** | jeton porteur ; < 24 caractères ⇒ refus de démarrer |
| `SUPABASE_URL` | non | sans elle, file en mémoire (mode démonstration) |
| `SUPABASE_SERVICE_ROLE_KEY` | non | clé de service, jamais journalisée |
| `PORT` | non | port d’écoute (défaut `8080`) |
| `LOG_LEVEL` | non | `debug`, `info`, `warning`, `error` |

---

## 6. Sécurité

- Aucun secret dans le dépôt : tout vient de l’environnement (`fly secrets`,
  variables Render), et `SERVICE_TOKEN` n’est **jamais** journalisé.
- Comparaison du jeton en temps constant (`AccountService.Auth.secure_compare/2`)
  et refus global (`503`) si le jeton serveur est absent.
- `/health` est la seule route publique ; elle n’expose ni compteur nominatif ni
  configuration sensible.
- Corps limité à 512 Ko, en-têtes à 16 Ko, délai de lecture 5 s, quatre
  accepteurs, `connection: close` : pas d’accumulation de connexions lentes.
- Quota 60 requêtes/minute par IP (fenêtre fixe, table ETS bornée).
- Journaux : méthode, chemin, statut, durée, IP — **jamais** de corps ni de jeton.
- Réponses avec `cache-control: no-store`, `x-content-type-options: nosniff`,
  `x-frame-options: DENY`, `referrer-policy: no-referrer`.
- Aucune interpolation SQL : les écritures passent par PostgREST en JSON.

---

## 7. Tests

```bash
npm run service:test          # sans Mix : elixirc + ExUnit
cd services/account_service && mix test   # si Mix est disponible
```

23 tests : jeton (5), liste blanche du corps PostgREST (1), quota (1), file
(3 : enfile/exécute, idempotence, reprise puis abandon), routeur (8), serveur
HTTP réel sur socket (5 : `/health`, 401/200, 413, `restore` → `job done`,
requête malformée).

---

## 8. Limites connues, dites franchement

1. **Le service n’est pas encore déployé.** Aucun compte Fly.io/Render n’est
   disponible ici : le code, l’image et la procédure sont prêts, la mise en
   ligne reste une commande à lancer.
2. **La file est en mémoire.** Un redémarrage perd les demandes *en cours*
   (les demandes abouties sont dans Supabase). Une seule machine, donc.
   L’étape suivante naturelle est Oban + Postgres, comme prévu initialement.
3. **Le service ne réinsère pas lui-même.** Il enregistre la demande et suit son
   état ; l’application exécute la création avec le secret local. C’est un choix
   de sécurité, pas un manque.
4. **Pas d’authentification par élève** : le jeton est celui du service, destiné
   à un appel machine (application ou script d’exploitation), pas à un navigateur.
5. **Pas de métriques Prometheus** : `/health` et `/v1/jobs` suffisent pour la
   supervision de cette version.
