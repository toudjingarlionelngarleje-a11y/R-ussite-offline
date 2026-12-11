# Validation stricte des entrées (v76.1 — zod)

## Principe

```
Formulaire (écran)
      │  schéma zod : message précis, appel réseau évité si invalide
      ▼
src/lib/cloudAuth.ts / AppContext.tsx   ← validation de bibliothèque (2ᵉ barrière)
      │
      ▼
Proxy /api/supabase  (api/_lib/validation.mjs)  ← forme de la requête, avant tout traitement
      │
      ▼
Supabase : RLS par auth.uid(), fonctions security definer   ← AUTORITÉ FINALE
```

La validation côté client est un **confort** (messages, rapidité) et une **deuxième barrière**
(librairies partagées). Ce qui fait foi reste **le serveur** : politiques RLS, RPC `security definer`
et proxy filtrant. Aucune décision de sécurité ne dépend du navigateur.

## Schémas disponibles (`src/lib/validation.ts`)

| Schéma | Règle |
|---|---|
| `emailSchema` | ≤ 254, espaces retirés, minuscules, forme stricte `nom@domaine.tld`, refuse `Nom <adresse>`, `@` multiples, caractères de contrôle internes |
| `loginPasswordSchema` | 1 à 128 caractères (**aucun minimum rétroactif** : les anciens comptes restent accessibles) |
| `newPasswordSchema` | **8 à 128** caractères, pas de caractère de contrôle, au moins 3 caractères distincts |
| `displayNameSchema` | 1 à 80, espaces normalisés, `<` et `>` interdits, pas de caractère de contrôle |
| `noteTextSchema` | 1 à 4 000, caractères de contrôle retirés (`sanitizeText`) |
| `categorySchema` / `examIdSchema` / `profileIdSchema` | liste et identifiants techniques : 2–64 caractères, jeu de caractères restreint |
| `paymentReferenceSchema` | 4–64, `[A-Za-z0-9._-]` |
| `registrationInputSchema` / `loginInputSchema` / `passwordReset*Schema` | objets complets, **champs inconnus ignorés** (pas d’`isAdmin` injecté) |

Helpers : `validate(schema, input)` → `{ ok: true, data }` ou `{ ok: false, message, field, code }` ;
`isValid(schema, input)` ; `sanitizeText(value, max)`.

## Points d’entrée branchés

| Endroit | Ce qui est validé |
|---|---|
| `AppContext.registerAccount` | nom, e-mail, mot de passe (8 min), catégorie — message précis par champ |
| `AppContext.loginAccount` | **e-mail si la saisie contient `@`, sinon nom** (comptes historiques hors-ligne), puis mot de passe |
| `AppContext.addNote` / `updateNote` | nettoyage + longueur + non-vide |
| `cloudAuth.establishCloudSession` / `createCloudAccount` | identifiants complets avant tout appel réseau |
| `cloudAuth.sendCloudPasswordReset` / `completeCloudPasswordReset` / `updateCloudPassword` | e-mail et nouveau mot de passe |
| `PasswordResetPanel` | pré-validation avant envoi (aucun appel inutile) |
| `AuthScreen` | `minLength=8` sur le mot de passe d’inscription |
| `api/supabase.mjs` | méthode, chemin décodé (≤ 512, sans `"` `\` `<` `>` ni contrôle), `origin` (≤ 512), `apikey` (8–4 096), type MIME, `content-length` numérique et ≤ 256 Ko |

Codes de refus du proxy : `WAF-METHOD` (405), `WAF-PATH-SHAPE` (400), `WAF-ENCODING` (400),
`WAF-ORIGIN-SHAPE` (400), `WAF-APIKEY` (401), `WAF-CONTENT-TYPE` (415),
`WAF-CONTENT-LENGTH` (400), `payload_too_large` (413).

## Décisions assumées

1. **Comptes historiques hors-ligne** : ils s’ouvrent avec un nom, pas un e-mail. La connexion valide
   donc un *nom* quand la saisie ne contient pas `@` — sinon ces comptes deviendraient inaccessibles.
2. **Mots de passe existants courts** : le minimum de 8 caractères s’applique aux **nouveaux** mots de
   passe uniquement. Aucune reconnexion d’un compte existant n’est cassée.
3. **Pas de règle de complexité artificielle** (majuscule/chiffre/symbole obligatoires) : elles
   poussent à `Password1!`. On garde longueur + 3 caractères distincts, et le contrôle de mots de
   passe compromis déjà présent (`evaluatePasswordStrength`).
4. **`sanitizeText` n’est pas une barrière XSS** : c’est un nettoyage de stockage. La protection XSS
   est assurée par React (échappement), l’absence de `dangerouslySetInnerHTML` et la CSP.

## Risques résiduels (signalés)

- La clé `anon` reste publique : un appel direct à `*.supabase.co` est toujours possible ; la barrière
  de données est la **RLS** (v75.0).
- Le quota de 50 req/min est **par instance** tant que `SUPABASE_SERVICE_ROLE_KEY` n’est pas posée
  sur Vercel (compteur partagé en base).
- `style-src 'unsafe-inline'` reste nécessaire à la CSP actuelle (surface XSS résiduelle, sans
  `unsafe-eval` ni script inline).

## Ajouter un champ plus tard

1. Déclarer/étendre le schéma dans `src/lib/validation.ts` (jamais de regex dans un écran).
2. Valider dans la librairie (`cloudAuth`, `AppContext`) **et** dans l’écran si l’erreur doit être
   affichée champ par champ.
3. Si le champ influence une requête serveur, ajouter la contrainte en base (RLS ou `CHECK`).
4. Ajouter un cas dans `tests/validation.test.mjs`.

## Vérifications

```
npm test                       51 / 51   (proxy 20, validation 24, endpoint 7)
V75 sécurité                   61 / 0
V74 consentement               108 / 0
V73 / V72 / V71 / V70 / V69 / V68   24 / 36 / 32 / 17 / 22 / 27 → 0 échec
smokeV74 (inscription réelle)  29 / 0
qaRegister (parcours complet)  écran suivant atteint, aucune erreur affichée
tsc --noEmit                   0 erreur
```
