# v76.3 — Quinze nouveaux examens et des données de terrain sur chaque cours

Date : 2026-11-22 · branche `arena/d4a0205d-r-ussite-offline` · APK `versionCode 82` / `76.3`

## 1. Demande

> « Ajoutes encore d'autres examens possible, enrichie chaque cours de chaque matière avec de
> nouvelles données. »

Deux livraisons dans la même version :

1. **15 nouveaux parcours d’examen** (100 → **115**), tous adossés à des matières existantes ;
2. une **nouvelle couche de données** sur **chacun des 130 000 cours** du catalogue, visible dans
   un nouvel onglet du lecteur.

## 2. Les quinze nouveaux examens

| Parcours | Catégorie | Matières mobilisées |
|---|---|---|
| Concours Travail Social & Développement Communautaire | Concours social & développement | travail social, protection de l’enfance, gestion de crises, démographie, sociologie, rédaction |
| Certification Protection de l’Enfance & Droits de l’Enfant | Certification sociale & juridique | protection de l’enfance, travail social, famille & successions, psychologie cognitive, éducation civique, rédaction |
| Certification Maintenance Biomédicale Hospitalière | Certification santé & technique | maintenance biomédicale, métrologie, électronique, soins infirmiers, imagerie médicale, QHSE |
| Concours Sécurité Routière & Régulation des Transports | Concours sécurité & mobilité | code de la route, mobilité urbaine, procédure pénale, sécurité privée, crises, psychotechnique |
| Certification Comptabilité des ONG & Gestion des Subventions | Certification gestion & finance | compta ONG, comptabilité, audit interne, gestion de projet, droit OHADA, rédaction |
| Certification Suivi-Évaluation & Redevabilité Bailleurs | Certification gestion de projets | suivi-évaluation, statistiques, économétrie, gestion de projet, éco. du développement, démographie |
| Concours Paie, CNPS & Protection Sociale | Concours droit social | paie & CNPS, inspection du travail, GRH, obligations, comptabilité, éthique |
| Certification Coopératives & Mutuelles de Santé | Certification économie sociale | coopératives, éco. agricole, entrepreneuriat, comptabilité, droit OHADA, finance |
| Concours Forage & Hydraulique Villageoise | Concours eau & infrastructures | forage, hydrologie & climat, mécanique des fluides, énergies renouvelables, QHSE, gestion de projet |
| Certification Métré & Économie de la Construction | Certification bâtiment | métré & devis, génie civil, architecture, plomberie, électrotechnique, contrôle budgétaire |
| Concours Douanes, Transit & Commerce CEMAC | Concours commerce & fiscalité | fiscalité & douanes, commerce maritime, droit OHADA, relations internationales, logistique, comptabilité |
| Certification Logistique & Chaîne d’Approvisionnement | Certification supply chain | logistique & douane, achats, ferroviaire, mobilité urbaine, contrôle budgétaire, QHSE |
| Concours Santé Communautaire & Épidémiologie de Terrain | Concours santé publique | santé publique, soins infirmiers, santé materno-infantile, nutrition, microbiologie, démographie |
| Certification Énergies Renouvelables & Solaire Hors Réseau | Certification énergie | énergies renouvelables, électrotechnique, thermo & froid, climat, hydrologie, gestion de projet |
| Concours Enseignement, Pédagogie & Didactique | Concours éducation | pédagogie, FLE & didactique, psychologie cognitive, méthodes de travail, français, inclusion |

Chaque parcours reçoit **4 annales inédites** (sessions 2023 → 2026) construites sur les questions
réelles des six matières concernées, avec durée, barème, consignes, type d’épreuve et matière
d’ancrage : **+60 annales**, soit **9 070 annales** au catalogue. Un index inverse
(`V763_EXAM_LINKS`) ajoute ces parcours aux `examIds` des matières, donc les filtres par matière et
par examen les voient immédiatement.

## 3. Les nouvelles données de chaque cours

`src/lib/courseFieldData.ts` (v76.3) compose, pour **n’importe lequel des 130 000 cours**, un
dossier de **32 à 33 données** déterministe (même cours = mêmes données, aucun réseau) :

### 3.1 Huit mesures recalculées sur le cours réel

| Mesure | Calcul |
|---|---|
| Volume du cours | mots des sections + synthèse + titre (espaces normalisés) |
| Notions distinctes | sections + formules explicites + repères de la fiche |
| Densité notionnelle | notions pour 100 mots |
| Charge d’entraînement | 1,5 min/QCM + 2 min/section + 6 min de fiche |
| **Indice de difficulté composite /100** | difficulté déclarée + densité + formules + niveau + Premium, borné 10–100 |
| **Empreinte à l’examen (%)** | annales citant le chapitre ÷ annales de la matière |
| Fenêtre de révision optimale | J0 → J+1/2 → J+3/4/5 → J+7/10/12 → J+21 selon l’indice |
| Temps de maîtrise total | lecture + entraînement + consolidation du niveau |

### 3.2 Contenus éditoriaux par domaine (et par matière pour les métiers)

- **3 métiers** avec mission et **geste professionnel** concret (les dix matières v76.2 ont leurs
  propres fiches métier : travailleur social de district, technicien biomédical, métreur, etc.) ;
- **contexte d’exercice** : zone CEMAC/UEMOA, monnaie FCFA, cadres et normes (SYSCOHADA, CDE,
  directives OMS, NF C 15-100, BAEL/Eurocode 2…), exemples locaux ;
- **4 seuils de maîtrise** avec la **preuve** attendue (audio de 3 minutes, chronométrage, score
  QCM ≥ 80 %, transfert à un pair) ;
- **3 risques** : conséquence réelle + prévention procédurale ;
- **3 questions d’entretien** avec la réponse attendue ;
- **calendrier de consolidation J0 → J+21** dont la charge suit le temps de maîtrise calculé.

Neuf profils de domaine couvrent le catalogue (sciences exactes, ingénierie, santé, droit,
économie-gestion, lettres-langues, sciences humaines, terre-agriculture, finance) ; les matières au
nom ambigu disposent d’une **famille explicite** (`FAMILY_OVERRIDES`) pour éviter tout classement
erroné — vérifié sur les 10 matières v76.2 et sur les langues (`lang_*` → lettres & langues).

## 4. Interface

Nouvel onglet **« Terrain & métiers (n) »** dans le lecteur de cours
(`src/screens/CourseReaderScreen.tsx`) et nouveau panneau `src/components/CourseFieldPanel.tsx` :

- bandeau de mesures en grille (valeur + unité + méthode de calcul) ;
- métiers et gestes, contexte et exemples locaux ;
- seuils de maîtrise, risques ;
- questions d’entretien repliables ;
- calendrier J0 → J+21 ;
- bouton **« Copier les données »** (export texte complet, `navigator.clipboard`, aucun réseau).

Un **teaser** résume 4 mesures et le volume de données dans le « Parcours complet », avec accès
direct à l’onglet.

## 5. Vérification reproductible

```bash
npx tsc -b                     # typage strict : 0 erreur
npm run build                  # PWA + précache
npm test                       # 51/51
npx esbuild /tmp/check763.mjs --bundle --platform=node --format=esm \
  --outfile=/tmp/check763.bundle.mjs --log-level=error && node /tmp/check763.bundle.mjs
```

Résultat mesuré :

```json
{ "exams": 115, "annales": 9070, "newExams": 15,
  "missingSubjects": [], "annalesParNouvelExamen": 4, "examsWithoutAnnale": [] }
```

Contrôle du moteur de données (12 matières, dont les 10 nouvelles et les langues) : aucune valeur
`NaN`, familles disciplinaires correctes, **3 métiers** et **32-33 données** par cours.

## 6. Sécurité

Cette version n’ajoute **aucun appel réseau, aucun secret, aucun stockage serveur** : le moteur lit
les objets déjà chargés (`Course`, `Chapter`, `Fiche`, `Question`, `Annales`) et calcule en mémoire.
Pas de `dangerouslySetInnerHTML`, pas de `eval`, pas de SQL. L’export texte passe par
`navigator.clipboard` avec un repli silencieux en cas de refus. Les règles AppSec du 11/12/2026
restent respectées ; RLS, proxy filtrant, rate limiting et validation zod sont inchangés.

## 7. Livraison

- APK **76.3** signé v2 + v3, `versionCode 82`, `versionName 76.3`, **3 729 652 octets**, SHA-256 `ed1201a0d0f6ed5b1c4605673a807e7c38b32b34c2f49d05e93594ef807a701d` ;
- Service Worker : cache `reussite-offline-secure-v82-1` ;
- `app-release.json` : `releaseId v76.3`, `code 82`, **115 examens**, **9 070 annales** ;
- écran d’ouverture, page `/install` et panneau de téléchargement alignés sur les nouveaux volumes ;
- anciens liens `/downloads/reussite-offline-7x/8x.apk` redirigés vers l’adresse stable.
