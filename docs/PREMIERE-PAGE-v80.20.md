# Première page sans catalogue — v80.20

**Version publiée :** `80.20` · `versionCode 128` · APK **3 807 566 octets**
**Empreinte SHA-256 :** `7c02aa82291a9f9e56d73b9c3f29b403af577a99eb39ec97fd899fc422b0d7d6`
**Cache PWA :** `reussite-offline-secure-v128-1` · **Régressions :** 335 tests, 0 échec · typage 0 erreur · build dans les budgets.

---

## Le défaut

La toute première page de l’application — l’écran de démarrage, avant même la connexion — publiait un
paragraphe de catalogue :

> Ouverture de ton espace — 250 matières, 115 examens, 250 000 chapitres (dont 100 000 au lycée,
> Seconde → Terminale) et 9 570 annales sont déjà dans ton appareil · lecture par l’IA disponible.

Ces chiffres n’apprennent rien à l’élève qui ouvre l’application : il n’a rien demandé, il attend que
l’espace s’ouvre. La première impression devenait une fiche commerciale, alors que le temps de
préparation dure quelques secondes. Les mêmes compteurs revenaient ensuite sur l’écran de connexion
(`250 matières · 250 000 chapitres`) et dans le bandeau d’accueil (`250 matières · 250 000 chapitres ·
150 000 cours & fiches`, pastille `115 examens`).

## Ce qui change

| Endroit | Avant | Après |
| --- | --- | --- |
| Écran de démarrage (`index.html`, `#boot-splash`) | paragraphe catalogue complet | « Ouverture de ton espace · lecture par l’IA disponible. » |
| Écran de connexion (`AuthScreen`) | `250 matières · 250 000 chapitres` | « Ton espace d’apprentissage, même hors connexion » |
| Bandeau d’accueil (`WelcomeScreen`) | `250 matières · 250 000 chapitres · 150 000 cours & fiches` | « Tout le programme dans l’appareil, accessible hors connexion » |
| Carte « Parcours d’examens & concours inclus » | pastille `115 examens` | pastille retirée (la liste des parcours reste) |
| Page d’installation du site (`/install.html`) | `250 matières · 115 examens · 250 000 chapitres · … · 9 570 annales` | « Le programme complet déjà dans l’appareil, accessible hors connexion · lecture par l’IA » |

## Ce qui ne bouge pas

- Le catalogue lui-même : **250 matières, 115 examens, 250 000 chapitres, 9 570 annales** restent
  entièrement dans l’application, et restent publiés dans les notes de version du site
  (`app-release.json`) et dans ce dépôt.
- L’écran de démarrage garde tout ce qui sert : le logo, le titre « Nova Éducation », la barre de
  progression (`.boot-bar`), la phrase d’attente « Première ouverture : quelques secondes de
  préparation. » et le bloc `#boot-download` (méthode d’installation adaptée à l’appareil).
- Le message de mise à jour reste sobre (v80.19) : ni notes de version, ni compteurs.

## Preuves

- `tests/bootSplashV8020.test.mjs` — **6 tests** : aucun compteur (`250 matières`, `115 examens`,
  `250 000 chapitres`, `9 570 annales`) sur l’écran de démarrage et dans `/install.html` ; aucune
  expression régulière de type « nombre + unité de contenu » dans `#boot-splash` ; écran de démarrage
  toujours complet (titre, barre, phrase d’attente, `#boot-download`) ; écran de connexion et bandeau
  d’accueil nettoyés ; version et build alignés (`80.20` / `128`).
- `node scripts/verify-apk.mjs` — APK conforme : `versionCode 128`, `versionName 80.20`, 95 fichiers
  web embarqués, signature **v2 + v3**.
- Bundle embarqué contrôlé : plus de paragraphe de catalogue dans `assets/www/index.html`.
- Suite complète : **335/335**, `tsc -b` 0 erreur, `npm run build` dans les budgets (100 fichiers
  précachés).

## Installation

Page `/install.html` (site ou APK) → « Version 80.20 » · 3,8 Mo · empreinte
`7c02aa82…22b0d7d6`. Mise à jour directe depuis l’application : bandeau « Mise à jour disponible —
v80.20 ».
