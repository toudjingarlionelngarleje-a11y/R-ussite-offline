# v80.26 — Enchaînement automatique des sessions

Demande : « Enchaîne automatiquement. »

## Le comportement

Dans l'onglet Quiz, une case à cocher :

> **Enchaîner automatiquement sur le chapitre suivant**
> À la fin d'une session, le chapitre suivant de la même matière démarre tout
> seul (dix secondes pour l'annuler). Les chapitres de ta classe passent en
> premier.

À la fin d'une session, l'écran de correction affiche :

```
Enchaînement — chapitre suivant : Terminale : intégrales (2/4)
Démarrage automatique dans 7 s — 3 questions.
[ Arrêter là ]  [ Continuer maintenant ]
```

Le compte à rebours est visible, l'annulation évidente : personne ne se retrouve
dans une épreuve qu'il n'a pas demandée.

## Les règles (`src/lib/quizChain.ts`)

| Règle | Pourquoi |
|---|---|
| Chapitres de la classe d'abord (`orderChaptersForLearner`) | Un élève de Terminale n'enchaîne pas sur un chapitre de Sixième |
| Le suivant, jamais celui qu'on vient de faire | Éviter la répétition immédiate |
| Parcours **circulaire** | Après le dernier chapitre on revient au premier : jamais de cul-de-sac |
| Questions déjà vues écartées | La session suivante n'est pas la même |
| Si tout a été vu, on repose quand même des questions | Mieux vaut réviser que bloquer |
| Chapitre sans question → sauté | Le contenu manquant ne casse pas la chaîne |
| Aucun enchaînement en examen blanc ni en mode « erreurs » | Une épreuve chronométrée ne se relance pas seule |
| Questions Réussite Plus filtrées si l'accès n'est pas actif | Aucune question payante glissée dans une session gratuite |

Le réglage est rangé dans `QuizLauncherMemory.autoChain`, donc mémorisé avec la
matière, le chapitre et le mode, sauvegardé et synchronisé (v80.25).

## Vérifications

`tests/quizChainV8026.test.mjs` — 14 tests : ordre par classe, chapitre suivant,
absence de chapitre courant, circularité, questions déjà vues, tout vu, chapitre
sans question, rien à enchaîner, borne du nombre de questions, et gardes de
source sur les deux écrans (interrupteur, mémorisation, carte d'enchaînement,
compte à rebours, annulation, exclusion de l'examen blanc, filtre Premium).

Suite complète : **419 tests, 0 échec**. `tsc -b` : 0 erreur. Build et budgets au vert.

## Livraison

APK `versionCode 134` / `versionName 80.26` — 3 758 504 octets,
SHA-256 `b05b21b9c5b6fc657b4cdb0a239f5708ec3877eb7cae72788352fc5aafcd125e`,
cache `secure-v134-1`.
