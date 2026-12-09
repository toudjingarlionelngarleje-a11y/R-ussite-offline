# Reverse proxy filtrant + limite de 50 requêtes/minute (v76.0)

## Schéma

```
Navigateur / PWA / APK
        │   https://reussite-offline.vercel.app/api/supabase/…
        ▼
┌──────────────────────────────────────────────┐
│  api/supabase/[...path].mjs  (Vercel)        │
│  1. quota 50 req/min par IP                  │
│  2. méthode autorisée (liste blanche)        │
│  3. chemin d’API connu                       │
│  4. motifs d’attaque (SQLi, XSS, …)          │
│  5. corps ≤ 256 Ko                           │
│  6. origine contrôlée + clé publique         │
│  7. délai amont 20 s                         │
└──────────────────────────────────────────────┘
        │  en-têtes en liste blanche
        ▼
   Supabase (auth / rest / storage / functions)
```

L’application ne connaît plus l’adresse directe du projet : `supabaseSync.ts` construit le client
sur `getSupabaseRequestBase()`, qui renvoie le proxy (`src/lib/proxyEndpoint.ts`).

## 0. Pourquoi une réécriture (et pas une route attrape-tout)

En dehors de Next.js, Vercel monte une fonction du dossier `api/` **à son chemin littéral** et ne
gère pas les crochets `[...slug]` comme une route attrape-tout. `api/supabase/[...path].mjs` n’était
donc joignable qu’à `/api/supabase/[...path]` — d’où un 404 sur `/api/supabase/rest/v1/...`.

Solution retenue :

| `vercel.json` | Rôle |
|---|---|
| `/api/supabase/(.*)` → `/api/supabase?__waf_path=$1` | amène tous les sous-chemins à la fonction `api/supabase.mjs` en conservant la requête d’origine |
| `/((?!api/).*)` → `/index.html` | repli SPA, qui **exclut** `/api/**` |

Le paramètre interne `__waf_path` est retiré avant tout contrôle et n’est **jamais** transmis à
Supabase (`stripInternalQuery`), ce qu’un test vérifie explicitement. Le chemin reçu est décodé puis
inspecté, donc un `%2e%2e` ou un `%20union%20select` glissé dans l’URL reste bloqué.

## 1. Limite de 50 requêtes par minute

- Fenêtre fixe de **60 s**, **50 requêtes** par **adresse IP** (`x-forwarded-for`, première valeur).
- Dépassement → **HTTP 429** avec `retry-after`, `x-ratelimit-limit: 50`,
  `x-ratelimit-window: 60`, `x-ratelimit-remaining: 0` et un message en français.
- Deux compteurs :
  - **mémoire** (par instance Vercel) : actif par défaut, aucun secret requis ;
  - **partagé en base** : table `rate_limit_buckets` + fonction `hit_rate_limit()`, activé
    automatiquement dès que la variable Vercel `SUPABASE_SERVICE_ROLE_KEY` est définie
    (compteur alors global, toutes instances confondues).
- Preuve SQL (base de production) : 55 appels avec la même clé →
  **50 autorisés / 5 bloqués**, compteur remis à zéro après 60 s.
- Preuve HTTP (`tests/proxy.test.mjs`) : 50 requêtes → `200`, 51e → `429`
  (`retry-after: 60`), et une **autre IP** reste à `200`.

## 2. Filtrage de chaque requête

| Contrôle | Règle | Test |
|---|---|---|
| Méthode | GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS uniquement | `TRACE` → **405** |
| Chemin | `auth/v1/`, `rest/v1/`, `storage/v1/`, `functions/v1/` seulement | `/api/supabase/admin/users` → **403 WAF-PATH** |
| Injection SQL | `union select`, `or 1=1`, `drop table`, `pg_sleep`, `information_schema`, `pg_catalog`… | requête piégée → **403 WAF-SQLI** |
| XSS | `<script`, `javascript:`, `onerror=`, `<iframe`… | nom piégé → **403 WAF-XSS** |
| Traversée | `..`, `%2e%2e`, `%252e` | `..%2f..%2fsecret` → **403** |
| En-têtes | `%0d`, `%0a`, caractères de contrôle | → **400** |
| Prototype | `__proto__`, `constructor[`, `prototype[` | → **403 WAF-PROTO** |
| Escalade | `Admin__`, `role="admin"` | → **403 WAF-ESCALATION** |
| Origine | site officiel, `*.vercel.app`, `127.0.0.1` / `localhost` | `https://pirate.example.com` → **403 WAF-ORIGIN** |
| Clé publique | en-tête `apikey` obligatoire | absent → **401 WAF-APIKEY** |
| Corps | 256 Ko maximum | 300 Ko → **413** |
| En-têtes | liste blanche stricte (ni cookie, ni en-tête exotique) | vérifié |
| Amont | 20 s maximum, erreur → **502/504** sans détail interne | vérifié |

Le **corps** n’est jamais scanné par les motifs (un élève peut écrire « select … from » dans ses
notes) : seuls le chemin et la requête le sont, le corps est borné et transmis tel quel.

## 3. Confidentialité

- Aucun contenu n’est journalisé : ni jeton, ni corps, ni e-mail.
- `cache-control: no-store` sur toutes les réponses du proxy.
- Le service worker ne touche jamais `/api/` (ni cache, ni repli `index.html`).
- En-têtes de sécurité ajoutés : `x-content-type-options: nosniff`, `x-supabase-proxy: nova-waf-v1`,
  `x-ratelimit-*`, `vary: origin`.

## 4. Ce que le proxy ne peut pas empêcher

La clé publique `anon` est, par nature, publique : un attaquant peut appeler
`https://<projet>.supabase.co` **directement**, sans passer par le proxy. La barrière réelle reste la
**RLS par `auth.uid()`** livrée en v75.0 (aucune donnée lisible sans session). Le proxy protège
l’application et absorbe le flood ; il ne remplace pas les politiques de la base.

## 5. Résilience

- Si le proxy est **injoignable** (panne réseau), le client retente **une seule fois** l’appel direct
  vers Supabase (`directFallbackUrl`) pour ne pas bloquer un élève hors connexion.
- Un **refus** (403 / 429 / 413) n’est **jamais** contourné : il remonte tel quel.
- APK : servi depuis `http://127.0.0.1:<port>`, il appelle le proxy public
  (`https://reussite-offline.vercel.app/api/supabase`) ; CORS est autorisé pour `127.0.0.1`.

## 6. Vérifications exécutées

```
npm test                                  24 tests / 24 réussis
  ├─ tests/proxy.test.mjs                 17 (requêtes HTTP réelles, amont simulé,
  │                                         réécriture Vercel reproduite)
  └─ tests/endpoint.test.mjs              7  (choix de l’adresse d’appel)
SQL hit_rate_limit (55 appels)            50 autorisés / 5 bloqués
V75 sécurité                              61 / 0
V74 consentement                          108 / 0
V73, V72, V71, V70, V69, V68              24, 36, 32, 17, 22, 27 → 0 échec
smokeV74 (inscription)                    29 / 0
tsc --noEmit                              0 erreur
```

## 7. Activer le compteur global (30 secondes, optionnel)

Dans Vercel → projet → *Settings* → *Environment Variables* : ajouter
`SUPABASE_SERVICE_ROLE_KEY` (type *Sensitive*, cible *Production*), puis redéployer.
Sans elle, la limite de 50/min reste appliquée **par instance** par le compteur mémoire.
