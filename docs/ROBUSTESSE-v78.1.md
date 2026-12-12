# v78.1 — Robustesse : plus d’écran blanc, plus de secret exporté, plus de fausse barre

**Date :** 22 novembre 2026 · **Version :** 78.1 · **versionCode :** 89
**APK :** `public/downloads/reussite-offline-89.apk` — 3 762 504 octets —
SHA-256 `f300bb7365b60a21cb95aaa22b5599dd5be11ef1258a1fb6a7c09c25841237d0`
**Tests :** 107 applicatifs (+12) et 23 Elixir, tous au vert · `tsc -b` 0 erreur · build vérifié

Cette version applique les corrections de l’[audit v78.0](ANALYSE-APP-v78.0.md).
Elle ne change **aucun contenu pédagogique** : 250 matières, 150 000 chapitres,
150 145 QCM, 149 075 flashcards, 9 570 annales, 115 examens, 50 langues.

## 1. Une erreur d’affichage n’efface plus l’application

`src/components/ErrorBoundary.tsx` entoure trois niveaux :

| Niveau | Rôle |
| --- | --- |
| racine (autour d’`AppProvider`) | une panne du fournisseur de données reste récupérable |
| authentification | un échec de connexion n’emporte pas l’écran de travail |
| par écran (`resetKey={screen}`) | la barrière se réarme seule quand on change d’écran |

L’écran d’erreur propose **retour au tableau de bord**, **réessayer**,
**recharger**, **copier le détail** et **effacer le journal**, et rappelle que
les cours, la progression et les notes restent sur l’appareil (rien n’est
perdu, rien n’est envoyé).

`src/lib/errorLog.ts` conserve les **20 dernières** erreurs dans
`localStorage` (`reussite_error_log_v1`). Avant écriture, `sanitizeMessage`
remplace : adresses e-mail → `[adresse]`, empreintes `pbkdf2$…` → `[empreinte]`,
`Bearer …` → `[jeton]`, chaînes hexadécimales ≥ 32 → `[empreinte]`, paramètres
d’URL sensibles → `[masqué]`. Aucun envoi réseau ; un stockage cassé ou plein
n’empêche jamais l’application de fonctionner.

## 2. L’export « Mes données » ne contient plus aucun secret

L’ancien export recopiait le profil tel quel, donc `passwordHash` (PBKDF2),
`twoFactor.pinHash`, `twoFactor.recoveryCodes` et `googleSub`. Le nouveau
contrat **`user-export-1`** (`src/lib/userDataExport.ts`) fonctionne en **liste
blanche** : 22 champs publics, plus deux booléens utiles
(`passwordPresent`, `twoFactorEnabled`), plus un drapeau `containsSecrets: false`.
Un champ inconnu (par exemple un futur champ interne) est **supprimé par
défaut** : c’est le sens de la liste blanche.

## 3. Les contenus hors ligne sont enfin honnêtes

Les cours, fiches et annales sont **embarqués dans l’application** : les
« télécharger » n’avait aucun sens.

- **`downloadItem`** ne simule plus une progression à coups de `setTimeout` et
  n’exige plus `isOnline` ; il enregistre l’élément (`version: 2`) et notifie
  « Disponible hors ligne ».
- **`DownloadsScreen`** titre « Contenus hors ligne », explique que Chrome peut
  vider ce stockage, réserve l’option Wi-Fi aux **mises à jour**, et n’affiche
  plus de bouton grisé faute de réseau.
- **`SubjectDownloadGate`** ne bloque plus un contenu déjà présent : bouton
  « Ouvrir … hors ligne » / « Rouvrir hors ligne », badge « Contenu déjà
  embarqué ».
- **`LibraryScreen`** aligne ses deux libellés.

## 4. Le consentement à l’assistance IA redevient explicite

`aiAssistanceConsent` passe à **`false`** par défaut (`src/context/AppContext.tsx`) :
l’assistance IA attend un accord explicite, révocable dans
*Réglages → Confidentialité*. Le lecteur IA conserve sa propre demande
d’autorisation (`AI_READER_CONSENT_KEY`).

## 5. Base de données : sélection déterministe à la connexion

Migration appliquée : `securite_v781_unicite_email_et_connexion_deterministe`.

`login_or_provision` résout d’abord l’identité GoTrue de l’adresse, puis retient
la ligne de profil **la plus ancienne** dont `owner_uid` est nul ou égal à cette
identité, avec un tri explicite (`created_at asc, id asc`). Le verrouillage
**8 échecs / 10 minutes** est conservé, les droits d’exécution restent
`anon, authenticated, service_role`, et `search_path` demeure figé.

**Correction d’audit.** Le rapport initial affirmait qu’aucune unicité n’existait
sur l’adresse des profils. Vérification faite, l’index
`idx_user_profiles_email_lower_uniq` **existe déjà** : la « ligne fantôme »
décrite était donc impossible et le point est reclassé **P0 → P1**. Le rapport a
été corrigé (`docs/ANALYSE-APP-v78.0.md`, section P1-0) et l’index redondant créé
pendant la vérification a été supprimé.

Reste planifié (P1, ≈ 3 jours) : retirer `password_hash`, `mfa_pin_hash`,
`mfa_recovery_hashes` et `mfa_secret_encrypted` de la portée d’`authenticated`
(`revoke` par colonne + écriture par fonction `SECURITY DEFINER`), puis migrer
les **2 comptes hérités** restants et supprimer la colonne.

## Vérifications

| Contrôle | Résultat |
| --- | --- |
| `npx tsc -b` | 0 erreur |
| `node --test tests/*.test.mjs` | **107 / 107** |
| `npm run service:test` | 23 / 23 |
| `npm run build` | OK, 100 fichiers précachés |
| APK | signé v2 + v3, vérifié par `apksigner`, `versionCode 89` |
| Base | migration appliquée, doublon refusé, `no_cloud_account` conforme |
