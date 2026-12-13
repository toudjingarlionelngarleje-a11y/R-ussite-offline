# Connexion avec un compte Google

**Dernière mise à jour** : v79.4 · 22 novembre 2026
**Référence unique** : ce fichier remplace les notes de version précédentes.

---

## 1. Où en est la connexion Google, exactement

| Élément | État |
| --- | --- |
| Parcours dans l’application | **fait et testé** (web, PWA, APK) |
| Navigation OAuth hors du proxy filtrant | **fait** (v79.3) |
| Traitement des refus Google (`error=access_denied`) | **fait** (v79.3) |
| Retour Android par lien profond `reussiteoffline://auth-callback` | **fait** (v67.0, vérifié) |
| Échange PKCE + relecture de l’identité côté serveur | **fait** |
| Message élève / panneau propriétaire | **fait** (v79.4) |
| **Fournisseur activé dans Supabase** | **non — `external_google_enabled : false`** |
| **Identifiant Google Cloud enregistré** | **non — `client_id` et `secret` à `null`** |

Deux lignes seulement ne dépendent pas du code, et elles demandent un accès au
compte Google. **Aucun secret ne doit être transmis par conversation, commit ou
paquet** : l’identifiant client vit dans Supabase.

---

## 2. La panne d’origine (corrigée en v79.3)

Depuis la v76.0, toutes les requêtes Cloud passent par le proxy filtrant
`/api/supabase`. Or `signInWithOAuth` ne produit qu’une **URL de redirection** :

```
https://reussite-offline.vercel.app/api/supabase/auth/v1/authorize?provider=google&…
```

Elle ne porte **aucune en-tête `apikey`** — c’est une navigation du navigateur.
Le proxy l’exige : `inspectRequest` répondait `401 WAF-APIKEY`, donc l’élève
voyait une page JSON « Clé publique absente » au lieu de Google.

**Correctif** : `directAuthorizeUrl()` ramène l’URL sur le domaine direct du
projet (`https://bfccjtyaoiubvlpflyee.supabase.co`) ; l’échange PKCE continue de
passer par le proxy, sous quota et filtrage. `tests/googleAuth.test.mjs` verrouille
les deux moitiés de la preuve (le proxy refuse sans clé ; l’URL réécrite ne
contient plus de proxy).

---

## 3. Activer le fournisseur (une seule fois, ~5 minutes)

### 3.1 Google Cloud Console

1. https://console.cloud.google.com → choisir ou créer un projet.
2. **APIs & Services → OAuth consent screen** : type **External**, nom de
   l’application « Nova Éducation », e-mail d’assistance et e-mail du
   développeur (les vôtres), puis enregistrer. Le mode « Testing » suffit pour
   vos propres comptes ; « Publish » ouvre à tous.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID →
   Web application**.
4. **Authorized redirect URIs** — coller exactement :

```
https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/callback
```

5. **Create**, puis copier le **Client ID** et le **Client secret**.

### 3.2 Supabase

1. https://supabase.com/dashboard/project/bfccjtyaoiubvlpflyee/auth/providers
2. **Google** → coller le Client ID et le Client secret → **Enable** → **Save**.

Les adresses de retour sont déjà correctes, rien à modifier :

```
Site URL        : https://reussite-offline.vercel.app/
Redirect URLs   : https://reussite-offline.vercel.app/**, reussiteoffline://auth-callback
```

### 3.3 Vérifier

Trois moyens, du plus rapide au plus complet :

| Moyen | Où | Ce qu’il montre |
| --- | --- | --- |
| Bouton « Vérifier maintenant » | Hub propriétaire → Connexion Google | bascule l’état en « Activée » sans redéploiement |
| `npm run google:check` | terminal | `✅ Connexion Google prête` (code 0) ou la réponse brute du serveur (code 1) |
| Bouton « Continuer avec Google » | écran de connexion | le parcours complet, sur web et sur APK |

`npm run google:check` fonctionne aussi en CI : il lit `VITE_SUPABASE_URL` /
`VITE_SUPABASE_ANON_KEY` (ou `SUPABASE_URL` / `SUPABASE_ANON_KEY`) avant le
fichier `.env`.

---

## 4. Ce qui se passe une fois Google activé

| Étape | Comportement |
| --- | --- |
| Clic | Vérification **avant** ouverture : si le fournisseur est inactif, message clair et aucun onglet cassé. |
| Web / PWA | Navigation pleine page → Supabase → Google → retour `https://…/?auth=google&code=…`. |
| APK Android | Le lien s’ouvre dans le navigateur du téléphone (Google refuse les WebView) ; retour par `reussiteoffline://auth-callback`, transmis au WebView par `MainActivity`. |
| Retour | Code PKCE échangé dans l’application, puis identité **relue côté serveur** (`/auth/v1/user`) avant de toucher au moindre profil local. |
| Refus | `?auth=google&error=access_denied` lu, expliqué, URL nettoyée. |
| Session | Reste ouverte 30 jours sur l’appareil ; déconnexion révocable d’un geste. |
| Premium | Les droits du Propriétaire sont appliqués à l’identité Google comme à un compte e-mail. |

---

## 5. Tests

`tests/googleAuth.test.mjs` — **15 tests** :

- retour web avec code, lien profond Android, jetons dans le fragment ;
- refus Google (`access_denied`) et message affiché ;
- origines étrangères refusées, hôtes de confiance ;
- URL d’autorisation forcée sur le domaine direct, et preuve que le proxy la
  refuse sans clé (`WAF-APIKEY`) ;
- phrases d’erreur (`provider is not enabled`, `redirect_uri_mismatch`, verifier
  PKCE perdu, quota) ;
- identité Google (identifiant stable, e-mail normalisé) et refus d’un compte
  e-mail déguisé ;
- navigation pleine page sur mobile.

Total du projet : **166 tests applicatifs** + **52 tests Elixir**.
