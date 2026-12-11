# v76.5 — Mode de lecture par l’IA (cours et exercices)

**Date** : 22 novembre 2026 · **Version** : 76.5 · **Code APK** : 84

L’IA de l’application peut désormais **lire à voix haute le cours et les exercices**.
La fonctionnalité demande d’abord une **autorisation explicite** : rien n’est lu avant
que l’élève n’ait accepté.

## 1. Demande d’autorisation (avant toute lecture)

Le bouton **« Lecture IA »** du lecteur de cours ouvre, à la première utilisation, une
fenêtre qui explique :

- ce qui est lu : **le cours** (objectifs, sections, explications approfondies, points clés,
  formules, cas concret corrigé, récapitulatif) et **les exercices** (énoncé, consignes,
  indice, corrigé si l’élève le demande) ;
- où se passe la lecture : **sur l’appareil uniquement**, sans envoi du texte sur Internet,
  sans compte supplémentaire, sans traqueur ni publicité ;
- ce que l’élève garde : pause, reprise, vitesse, arrêt immédiat et **retrait de
  l’autorisation** à tout moment.

Deux choix : **« Pas maintenant »** (aucune lecture, rien n’est enregistré) ou
**« Autoriser la lecture par l’IA »**.

L’accord est conservé dans `localStorage` sous la clé `reussite_ai_reader_consent_v1`,
avec la **date ISO**, la **version de la politique** (`2026-11-22`), le **moteur retenu**
(`native` ou `web`) et la **source** (`reader` ou `settings`). Un enregistrement d’une
autre version de politique est ignoré : l’accord est redemandé.

## 2. Barre de lecture

| Commande | Effet |
| --- | --- |
| **Lire / Pause / Reprendre** | démarre, suspend, reprend la phrase en cours |
| **◀ / ▶** | partie précédente / suivante (section, exercice, corrigé, cas) |
| **■ Arrêter** | arrête la voix et remet la lecture à zéro |
| **0,8× · 1× · 1,2× · 1,4×** | vitesse, appliquée aussi au réglage d’accessibilité `audioRate` |
| **Le cours / Les exercices / Cours + exercices** | périmètre lu, reconstruit en direct |
| **Corrigés lus / masqués** | ajoute ou retire les corrigés (masqués par défaut) |
| **Retirer l’autorisation** | révoque l’accord immédiatement |

La barre affiche la **partie en cours**, la **phrase n/N**, la **progression** et la
**durée estimée** (≈ 14 caractères par seconde à vitesse 1).

## 3. Deux moteurs, aucune sortie réseau

| Contexte | Moteur | Détail |
| --- | --- | --- |
| **APK Android** | pont natif `ReussiteTts` → `android.speech.tts.TextToSpeech` | français, phrase par phrase (`QUEUE_FLUSH`, `UtteranceProgressListener`), vitesse bornée 0,5 → 1,8, arrêt en arrière-plan (`onPause`), libération à la fermeture (`onDestroy`) |
| **Navigateur / PWA** | `window.speechSynthesis` | `fr-FR`, vitesse identique au réglage, annulation propre à chaque phrase |
| **Aucun moteur** | — | message explicite : installer « Synthèse vocale Google » ou la voix française (Paramètres → Système → Langues → Synthèse vocale) |

Aucun appel réseau n’est effectué par la lecture : la file de phrases est calculée
localement, de façon déterministe.

## 4. Préparation du texte pour la voix

- `x²` → « au carré », `x³` → « au cube », `√` → « racine carrée de » ;
- `≥` → « supérieur ou égal à », `≤` → « inférieur ou égal à », `≠` → « différent de » ;
- `×` → « fois », `÷` → « divisé par », `±` → « plus ou moins », `≈` → « environ » ;
- `%` → « pour cent », `°` → « degrés », `€` → « euros », `FCFA` → « francs CFA » ;
- `→` → « vers », `←` → « depuis », `=` → « égale » ;
- Markdown retiré (`**`, `#`, `` ` ``, `_`, `~~`), tableaux et puces aplatis ;
- **balises neutralisées** (le texte est prononcé, jamais interprété : pas de `innerHTML`) ;
- phrases **découpées à 180 caractères maximum**, coupe prioritaire sur `;`, `:`, `,` puis espace.

## 5. Contrôles et tests

```text
npx tsc -b     0 erreur
npm run build  OK (précache du service worker)
npm test       64/64  (+13 tests sur la lecture par l’IA)
```

Les 13 tests couvrent : normalisation de la notation, neutralisation du HTML, découpage
des phrases (longueur maximale, aucun mot perdu), scripts « cours », « exercices »,
« tout + corrigés », libellés et textes non vides, estimation de durée, absence
d’enregistrement sans accord, accord daté/versionné puis révocable, refus d’un accord
d’une autre version de politique, message clair sans moteur vocal, remise à zéro après arrêt.

Une simulation hors navigateur a également vérifié les deux moteurs : **26 phrases lues**
jusqu’à `finished` avec la voix navigateur, **14 phrases** avec le pont natif simulé,
progression à 100 %.

## 6. Fichiers

- `src/lib/aiReader.ts` — autorisation, détection du moteur, normalisation, découpage,
  construction des scripts, moteur de lecture (`AiReaderEngine`).
- `src/components/AiReaderConsentDialog.tsx` — **demande d’autorisation**.
- `src/components/AiReaderBar.tsx` — barre de lecture et ses commandes.
- `src/screens/CourseReaderScreen.tsx` — bouton « Lecture IA », script mémoïsé, panneaux.
- `src/screens/PrivacySettingsScreen.tsx` — carte « Lecture par l’IA — autorisation »
  (état, date, moteur, autoriser/retirer).
- `android/app/src/main/java/com/reussiteoffline/app/MainActivity.java` — pont
  `ReussiteTts` (`TextToSpeech`) et remontée d’évènements au WebView.
- `tests/aiReader.test.mjs` — 13 tests.

## 7. Téléchargement

- Site : <https://reussite-offline.vercel.app>
- Installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-84.apk>
- Métadonnées : <https://reussite-offline.vercel.app/app-release.json>
- Release : <https://github.com/toudjingarlionelngarleje-a11y/R-ussite-offline/releases/tag/v76.5>
