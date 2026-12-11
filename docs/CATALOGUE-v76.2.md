# v76.2 — Dix nouvelles matières : le catalogue passe de 240 à 250

Date : 2026-11-22 · branche `arena/d4a0205d-r-ussite-offline` · APK `versionCode 81` / `76.2`

## 1. Ce qui change

Le catalogue comptait **240 matières** (200 matières scolaires et professionnelles, 12 langues
créées en v51.0, 28 langues créées en v65.0). La demande était d’atteindre **250 matières** avec
du contenu réel. Dix matières de métier ont donc été ajoutées, **sans nouvelle langue** (les 50
langues restent inchangées) et **sans doublon de nom** avec les 240 existantes.

| # | Matière | Identifiant | Niveaux | Examens rattachés |
|---|---------|-------------|---------|-------------------|
| 241 | Travail social & intervention sociale | `travail_social_intervention` | 3e → L3 | certificat WASH, ENSP santé publique, certification professionnelle |
| 242 | Maintenance biomédicale & équipements hospitaliers | `maintenance_biomedicale` | Tle → Master | concours paramédical, maintenance industrielle, BTS génie électrique |
| 243 | Sécurité routière & code de la route | `securite_routiere_code` | 3e → Tle | gendarmerie OPJ, police/douanes, certification professionnelle |
| 244 | Comptabilité & finance des ONG et projets | `comptabilite_ong_projets` | Tle → Master | suivi-évaluation, audit et expertise comptable, certification professionnelle |
| 245 | Suivi-évaluation & performance des projets | `suivi_evaluation_projets` | L1 → Master | suivi-évaluation, ENA territorial, certification professionnelle |
| 246 | Paie & protection sociale (CNPS) | `paie_protection_sociale` | Tle → L3 | inspection du travail et paie, supply/RH, concours administratif |
| 247 | Gestion des coopératives & mutuelles | `cooperatives_mutuelles` | 2nde → L2 | entrepreneuriat agricole, fintech et microfinance, certification professionnelle |
| 248 | Protection de l’enfance & droits de l’enfant | `protection_enfance` | 2nde → L3 | éducation inclusive, WASH humanitaire, ENSP santé publique |
| 249 | Forage & maintenance des ouvrages hydrauliques | `forage_hydraulique` | Tle → L3 | WASH humanitaire, eaux et forêts, ENSTP travaux publics |
| 250 | Métré, devis & économie de la construction | `metre_devis_batiment` | Tle → L3 | ENSTP travaux publics, génie civil, énergie et BTP |

Chaque matière respecte le contrat de la vague v36.0 : `id` en `snake_case`, `shortName`,
**au moins trois `examIds` réellement présents** dans les 100 examens, `classLevels`, `color`,
`icon`, `description` (« 120 chapitres : … » énumérant les douze thèmes) et `sizeKb`.

## 2. Contenu réel : 12 modules × 10 étapes, puis 520 chapitres

`src/data/newSubjectsV762/modules.ts` contient **120 modules** (10 matières × 12 modules). Chaque
module porte quatre éléments propres à son métier :

1. **le concept de référence** — ex. « la boue refroidit l’outil et remonte les cuttings » (forage),
   « les heures supplémentaires se majorent selon le barème » (paie) ;
2. **la règle de l’art** — ex. « le signalement est écrit, daté et transmis au service compétent » ;
3. **le piège d’examen** — ex. « confondre air médical et oxygène sur un détendeur » ;
4. **le cas de terrain** — ex. « essai de pompage d’un forage de 60 mètres en terrain argileux ».

Ces quatre champs sont repris par le moteur de la v36.0 dans les **10 étapes** de chaque module
(situation d’amorce, mots du métier, règle de l’art, démonstration geste par geste, incident,
norme, dossier technique, chiffrage, parole au client, bilan), soit **120 chapitres rédigés par
matière** — avec, pour chacun, cours en 4 sections, fiche, QCM corrigé à 4 options, flashcards et
annales (3 par matière dès cette vague).

La **vague de complétude** (v44.0 → 500 chapitres, puis v47.0 → 520) porte ensuite chaque nouvelle
matière à **520 chapitres**, exactement comme les 240 précédentes : le catalogue reste homogène,
sans matière « à moitié remplie ».

## 3. Ce qui a été modifié dans le code

| Fichier | Modification |
|---------|--------------|
| `src/data/newSubjectsV762/subjects.ts` | **nouveau** — les 10 matières (`NEW_SUBJECTS_V762`) |
| `src/data/newSubjectsV762/modules.ts` | **nouveau** — 120 modules (`NEW_SUBJECT_MODULES_V762`) |
| `src/data/extensionV36/builder.ts` | `buildNewSubjectsV36(existing, subjects, modules = …V36)` devient **paramétrable** ; ajout de `buildNewSubjectsV762` (`idPrefix: 'x762n'`, `annalesCount: 3`) |
| `vercel.json`, `src/lib/apkTransfer.ts` | les anciens liens de téléchargement couvrent désormais `8x`/`9x` (`/downloads/reussite-offline-81.apk` redirige vers l’adresse stable) : un téléphone qui garde un lien d’une version précédente ne reçoit plus la page HTML à la place de l’APK |
| `src/data/index.ts` | import, ajout à `SUBJECTS`, construction de `X762_NEW_SUBJECTS_EXTENSION` avant la chaîne de consolidation, agrégation des `.courses/.fiches/.questions/.flashcards/.annales`, ensemble `NEW_SUBJECT_IDS_V762` **exclu** de `LEGACY_SUBJECTS`, `SUBJECTS_V24` à `SUBJECTS_V27`, `SUBJECTS_FOR_BOOST` et `SUBJECTS_FOR_PROOF_BOOST` |

L’exclusion est le point sensible : les vagues v29.0, v30.0, v32.0, v37.0 et v40.0 injectent des
modules **recyclés** dans les matières historiques. Sans exclusion, les dix nouvelles matières
auraient reçu des chapitres empruntés à d’autres métiers (le moteur lève d’ailleurs une erreur
explicite — `[v24.0] Aucun module « consolidation » pour la matière …` — si on oublie l’une des
exclusions, ce qui a été vérifié pendant le développement).

Aucun secret, aucune `eval`, aucun `dangerouslySetInnerHTML`, aucun SQL concaténé n’a été introduit :
la vague ne touche que des fichiers de données statiques et le câblage du catalogue (règles AppSec
du 11/12/2026 respectées, la sécurité n’est pas impactée par cette livraison).

## 4. Vérification reproductible

```bash
# 1) typage strict
npx tsc -b

# 2) comptage réel du catalogue (aucune estimation)
npx esbuild /tmp/dump.mjs --bundle --platform=node --format=esm \
  --outfile=/tmp/dump.bundle.mjs --log-level=error && node /tmp/dump.bundle.mjs

# 3) build PWA + tests
npm run build
npm test
```

Résultat mesuré :

```json
{
  "subjects": 250,
  "chapters": 130000,
  "courses": 130000,
  "fiches": 130000,
  "questions": 130145,
  "flashcards": 129075,
  "annales": 9010,
  "exams": 100,
  "dupIds": [],
  "dupNames": [],
  "chaptersMin": 520,
  "chaptersMax": 520,
  "subjectsWithoutChapters": [],
  "examIdsValid": true
}
```

- **Aucune matière sans chapitre**, minimum = maximum = **520 chapitres** (homogénéité conservée).
- **Aucun identifiant ni nom en doublon** (vérifié sur les 250 matières).
- **Tous les `examIds` des dix nouvelles matières existent** parmi les 100 examens.
- `npx tsc -b` : 0 erreur · `npm run build` : OK (99 fichiers précachés) · `npm test` : **51/51**.

## 5. Livraison

- APK **76.2** signé v2 + v3, `com.reussiteoffline.app`, `versionCode 81`, **3 713 268 octets**,
  SHA-256 `d676c6e4d0e032f6c4ef91772e1ef0c59ca1d133ff8772fb8117d8fd5cd3574d`.
- Service Worker : cache `reussite-offline-secure-v81-1`.
- Manifeste `app-release.json` : `releaseId v76.2`, `code 81`, volumes réels du catalogue — c’est lui
  qui déclenche le bandeau « Nouvelles données disponibles » chez les élèves déjà installés.
- Écran d’ouverture, page `/install` et panneau de téléchargement alignés sur les nouveaux volumes
  (250 matières, 130 000 chapitres, 9 010 annales, APK 3,5 Mo).
