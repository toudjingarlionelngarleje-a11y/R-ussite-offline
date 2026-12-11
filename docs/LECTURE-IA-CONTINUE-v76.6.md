# v76.6 — Lecture par l’IA : déroulement continu, sans saut ni modification

**Date** : 22 novembre 2026 · **Version** : 76.6 · **Code APK** : 85

L’IA de lecture suit désormais le déroulement **de la première à la dernière phrase**
et ne modifie le parcours **que sur ordre de l’élève**.

## 1. Ce qui a changé

| Situation | Avant (v76.5) | Maintenant (v76.6) |
| --- | --- | --- |
| Voix lente ou silencieuse | minuterie qui **passait à la phrase suivante** (texte sauté) | la voix est **attendue** ; après une reprise de la même phrase, **pause au même endroit** |
| Enchaînement des phrases | évènements en retard pouvaient provoquer **double lecture ou saut** | un **jeton de lecture** invalide tout évènement d’une ancienne phrase |
| Changement de vitesse | la phrase en cours était **relue** | la nouvelle vitesse s’applique **à partir de la phrase suivante** |
| Changement de périmètre (cours / exercices / corrigés) | **retour à la présentation** | **reprise à la partie en cours** |
| Application en arrière-plan (Android) | lecture perdue, état bloqué | évènement `stopped` du pont natif → **pause conservant la place** |
| Phrases très courtes (« 1. », « Point clé. ») | débit saccadé | **collées à leur voisin** (débit continu) |
| Texte « a < b < c » | pouvait être pris pour une balise | conservé tel quel ; seules les vraies balises sont retirées |

## 2. Règles de continuité (moteur `AiReaderEngine`)

1. **Une phrase n’est jamais sautée.** La seule façon d’avancer est : `onend` du moteur
   vocal, ou `done` du pont natif. Aucune minuterie ne fait avancer la file.
2. **Surveillance sans saut.** Si aucune fin n’arrive, le moteur demande au moteur vocal
   s’il parle encore (`isSpeaking()` / `speechSynthesis.speaking`) : s’il travaille, on
   attend ; sinon la **même phrase** est reprise **une fois**. Deuxième alerte → **pause**
   avec le message « Aucune phrase n’a été sautée ».
3. **Jeton de lecture.** Chaque phrase porte un numéro ; les évènements d’une phrase
   précédente (fin tardive, annulation, erreur) sont ignorés : ni redite, ni saut.
4. **Vitesse.** `setRate()` ne fait que changer la valeur ; la phrase en cours termine à
   l’ancienne vitesse, les suivantes prennent la nouvelle.
5. **Périmètre.** La barre mémorise la partie en cours (`section-3`, `exercise-2`, `case`…).
   Si le script est reconstruit (ajout des corrigés, passage cours → exercices), la
   lecture reprend à cette partie ; si l’élève change de **chapitre**, la lecture repart
   du début du nouveau chapitre.
6. **Actions explicites uniquement** : ◀ / ▶ (partie précédente / suivante), Pause,
   Reprendre, Arrêter, changement de périmètre, de vitesse ou de chapitre. Rien d’autre
   ne modifie le déroulement.
7. **Interruption Android.** `MainActivity.onPause()` arrête la voix et émet `stopped` :
   la page passe en pause en conservant la phrase ; « Reprendre » repart de cette phrase.

## 3. Vérifications

```text
npx tsc -b     0 erreur
npm run build  OK
npm test       71/71  (+7 tests de continuité)
```

Nouveaux tests :

- la lecture native **lit toutes les phrases, dans l’ordre, jusqu’au bout** — la liste
  prononcée est **exactement** la liste du script (comparaison phrase par phrase) ;
- une **erreur du moteur** reprend **la même phrase** (jamais la suivante) ;
- **deux échecs de suite** → pause, progression inchangée ;
- **interruption du téléphone** → pause au même endroit, même progression ;
- **changement de vitesse** → aucune nouvelle lecture déclenchée ;
- **reprise à une partie précise** → la lecture ne repart pas de la présentation ;
- **inégalités mathématiques** conservées, vraies balises retirées.

Simulation hors navigateur (moteur natif simulé) : **11/11 phrases** prononcées dans
l’ordre exact, statut `finished`, progression 100 %, pause/reprise sans saut, aucune
redite au changement de vitesse.

## 4. Fichiers

- `src/lib/aiReader.ts` — jeton de lecture, surveillance sans saut, reprise de la même
  phrase, `start(..., { startAtSegmentIndex })`, `setRate()` non interruptif, fusion des
  fragments courts, normalisation HTML resserrée.
- `src/components/AiReaderBar.tsx` — reprise à la partie en cours lors d’un changement de
  périmètre, redémarrage au changement de chapitre, libellés « lecture continue ».
- `android/app/src/main/java/com/reussiteoffline/app/MainActivity.java` — évènement
  `stopped` à la mise en arrière-plan.
- `tests/aiReader.test.mjs` — 20 tests au total pour la lecture par l’IA.

## 5. Téléchargement

- Site : <https://reussite-offline.vercel.app>
- Installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-85.apk>
- Métadonnées : <https://reussite-offline.vercel.app/app-release.json>
- Release : <https://github.com/toudjingarlionelngarleje-a11y/R-ussite-offline/releases/tag/v76.6>
