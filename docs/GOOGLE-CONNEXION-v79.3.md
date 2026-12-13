# Connexion Google — état réel et marche à suivre (v79.3)

**Date** : 22 novembre 2026 · **Version** : 79.3

## 1. Pourquoi elle ne marchait pas

Deux causes, indépendantes. La première était dans notre code, la seconde est une
configuration qui n’appartient qu’au propriétaire du projet.

### Cause A — la navigation OAuth passait par le pare-feu (notre bug)

Depuis la v76.0, toutes les requêtes Cloud passent par le proxy filtrant
`/api/supabase`. Or `signInWithOAuth` construit une **simple URL de
redirection** :

```
https://<hôte-du-client>/auth/v1/authorize?provider=google&redirect_to=…&code_challenge=…
```

Cette URL ne porte **aucune en-tête `apikey`** — c’est une navigation du
navigateur, pas une requête d’API. Le proxy, lui, exige la clé :
`inspectRequest` répond `401 WAF-APIKEY`. L’élève voyait donc une page JSON
« Clé publique absente » à la place de Google. **Corrigé** : l’URL
d’autorisation est ramenée sur le domaine direct du projet
(`https://bfccjtyaoiubvlpflyee.supabase.co`), l’échange PKCE continuant de passer
par le proxy. Un test le verrouille (`tests/googleAuth.test.mjs`) : il vérifie
d’abord que le proxy refuse la requête sans clé, puis que la même URL sur le
domaine direct n’a plus de proxy du tout.

### Cause B — le fournisseur Google est désactivé dans Supabase

Relevé sur le projet `bfccjtyaoiubvlpflyee` le 22 novembre 2026 :

| Réglage | Valeur |
| --- | --- |
| `external_google_enabled` | **false** |
| `external_google_client_id` | `null` |
| `external_google_secret` | `null` |
| `site_url` | `https://reussite-offline.vercel.app/` |
| `uri_allow_list` | `https://reussite-offline.vercel.app/**, reussiteoffline://auth-callback, http://127.0.0.1:47821/**, http://localhost:3000/**` |

Autrement dit : le serveur d’authentification répondrait
`« Unsupported provider: provider is not enabled »` même avec la cause A
corrigée. Les adresses de retour, elles, sont déjà correctes — rien à changer de
ce côté.

**Cette partie ne peut pas être faite depuis le code** : elle exige la création
d’un identifiant OAuth dans **votre** projet Google Cloud, donc une connexion à
votre compte Google. Aucun secret ne doit transiter par la conversation, par le
dépôt ou par le paquet : l’identifiant client vit dans Supabase, point final.

## 2. Les cinq minutes qui restent

### 2.1 Google Cloud Console

1. https://console.cloud.google.com → sélectionner (ou créer) un projet.
2. **APIs & Services → OAuth consent screen** : type **External**, nom
   « Nova Éducation », e-mail d’assistance, puis enregistrer. Laisser l’écran en
   mode « Testing » suffit pour vos propres comptes ; « Publish » est nécessaire
   pour ouvrir à tout le monde.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID →
   Web application**.
4. Dans **Authorized redirect URIs**, coller exactement :

```
https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/callback
```

5. **Create** → copier l’**Client ID** et le **Client secret**.

### 2.2 Supabase

1. https://supabase.com/dashboard/project/bfccjtyaoiubvlpflyee/auth/providers
2. **Google** → coller le Client ID et le Client secret → **Enable** →
   **Save**.

### 2.3 Vérifier

```bash
npm run google:check
```

Le script interroge les deux points publics et conclut :

- `✅ Connexion Google prête` — le bouton « Continuer avec Google » fonctionne ;
- sinon, il affiche ce que le serveur répond (`provider is not enabled`) et
  rappelle les trois étapes.

Dans l’application, l’écran de connexion affiche désormais le même diagnostic,
avec les deux adresses à copier et un bouton « Vérifier à nouveau ».

## 3. Ce que fait l’application une fois Google activé

Le parcours existait depuis la v67.0 ; la v79.3 le rend fiable :

| Étape | Comportement |
| --- | --- |
| Clic | Vérification **avant** ouverture (fournisseur actif ?). Si non : message clair, aucun onglet cassé. |
| Web / PWA | Navigation pleine page vers Supabase → Google → retour `https://…/?auth=google&code=…`. |
| APK Android | Lien ouvert dans le navigateur du téléphone (Google refuse les WebView), retour par `reussiteoffline://auth-callback`. |
| Retour | Code PKCE échangé **dans l’application**, puis identité **relue côté serveur** (`/auth/v1/user`) avant de toucher au moindre profil. |
| Refus | `error=access_denied` est maintenant traité (avant v79.3, il ne se passait rien). |
| Session | Reste ouverte 30 jours sur l’appareil, révocable d’un geste. |

## 4. Ce qui est testé

`tests/googleAuth.test.mjs` — **15 tests** :

- retour web avec code, retour Android, jetons dans le fragment ;
- refus Google (`access_denied`) et message affiché ;
- origines étrangères refusées, hôtes de confiance ;
- URL d’autorisation forcée sur le domaine direct, et preuve que le proxy la
  refuse sans clé ;
- phrases d’erreur (`provider is not enabled`, `redirect_uri_mismatch`, verifier
  perdu, quota) ;
- identité Google (identifiant stable, e-mail normalisé) et refus d’un compte
  e-mail déguisé ;
- navigation pleine page sur mobile.

Total du projet : **166 tests applicatifs** au vert, plus les 52 tests Elixir.
