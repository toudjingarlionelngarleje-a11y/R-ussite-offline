# « Le Cloud ne marche pas » — mesurer au lieu de supposer (v80.9)

## Ce qui rendait le Cloud fragile

Le site passe **toutes** ses requêtes Cloud par une fonction Vercel :
`/api/supabase` (WAF + quota). Le repli vers l’adresse directe du projet
n’existait que sur une **erreur réseau** (`fetch` qui lève). Or les pannes
réelles du proxy arrivent en réponse HTTP :

| Réponse du proxy | Ce que faisait l’application | Ce que Supabase faisait |
| --- | --- | --- |
| `429` — quota de 50 requêtes/minute dépassé | échec, aucun repli | répondait normalement |
| `502` / `503` — fonction serverless en panne | échec, aucun repli | répondait normalement |

Autrement dit : un composant **facultatif** pouvait couper tout le Cloud, sans
aucune issue et sans la moindre trace exploitable. C’est exactement la situation
« ça ne marche toujours pas » impossible à diagnostiquer à distance.

## Correctifs

### 1. Le proxy devient un accélérateur, jamais un péage

```ts
// src/lib/supabaseSync.ts
const response = await fetch(input, init);
if (fallback && shouldBypassProxy(response.status, response.headers)) {
  return await fetch(fallback, init);   // rejoué une fois, en direct
}
```

`shouldBypassProxy` (pur, testé) ne déclenche le repli que sur une réponse
**du proxy** (`x-supabase-proxy: nova-waf…`) en `429` ou `5xx`. Un refus de
sécurité (`400`, `401`, `403`) n’est **jamais** contourné : le WAF garde son
rôle. Une réponse venant réellement de Supabase n’est jamais rejouée.

### 2. Un diagnostic en quatre points, avec des chiffres

`src/lib/cloudDiagnostics.ts` — `runCloudSelfTest()` :

| Étape | Question à laquelle elle répond |
| --- | --- |
| `config` | ce build contient-il les identifiants Cloud ? |
| `proxy` | `/api/supabase` répond-il, et en combien de ms ? |
| `direct` | le projet Supabase est-il joignable depuis cet appareil ? |
| `session` | une session est-elle ouverte (sinon la RLS refuse les données personnelles) ? |

La sonde utilisée est `/auth/v1/health` : publique, sans jeton, sans donnée
personnelle. La phrase finale nomme la cause :

```
Aucun chemin vers Supabase ne répond depuis cet appareil :
le réseau (ou un filtrage) bloque les deux adresses.
```

Elle est affichée dans **Stockage & synchronisation** (« Tester maintenant ») et
sur l’**écran de connexion** (« Tester la liaison Cloud »), avec le détail
`HTTP 200 en 240 ms (via le proxy)`.

### 3. Les incidents deviennent lisibles côté serveur

Migration `20261122210000_client_cloud_reports.sql` :

- table `client_cloud_reports` — `stage`, `code`, `detail`, `app_version`,
  `user_agent`, `created_at` ; **aucune lecture** par `anon` ni `authenticated` ;
- fonction `security definer` `report_cloud_incident(...)`, limitée à
  **30 rapports / 10 minutes / étape** ;
- côté client (`src/lib/cloudReports.ts`) : envoi par le proxy puis en direct,
  un rapport maximum toutes les 10 minutes par étape, aucun secret transmis,
  jamais bloquant.

L’écran affiche l’identifiant (`inc-…`) à citer : il contient exactement ce que
l’appareil a observé.

## Preuves

```text
shouldBypassProxy(429 | 502 | 503 + en-tête proxy) = true
shouldBypassProxy(400 | 401 | 403 + en-tête proxy) = false
shouldBypassProxy(429 sans en-tête proxy)          = false   (réponse Supabase)
directFallbackUrl(...) = https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/health
```

La fonction `report_cloud_incident` et la table ont été créées en base le
13 décembre 2026 (projet `bfccjtyaoiubvlpflyee`), grants compris.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `src/lib/proxyEndpoint.ts` | `isProxyResponse`, `shouldBypassProxy` (purs) |
| `src/lib/supabaseSync.ts` | repli sur 429/5xx du proxy |
| `src/lib/cloudDiagnostics.ts` | `runCloudSelfTest`, `diagnoseAndReportCloud` |
| `src/lib/cloudReports.ts` | remontée d’incident, limitée et sans secret |
| `supabase/migrations/20261122210000_client_cloud_reports.sql` | table + fonction |
| `src/screens/StorageSyncScreen.tsx` | carte « Diagnostic du Cloud » |
| `src/screens/AuthScreen.tsx` | diagnostic sur place quand le serveur ne répond pas |
| `tests/cloudDiagnosticV809.test.mjs` | 8 tests |

## Contrôles

```text
tsc -b            0 erreur
npm run build     OK
npm test          246 tests — 246 réussis, 0 échec
APK               3 791 176 octets · code 117 · 80.9 · v2+v3
SHA-256           a2d0f3e480c756c5a81df98f73616e0c89562d9c35a836c26e0dcb6b5ff92412
cache             secure-v117-1
```
