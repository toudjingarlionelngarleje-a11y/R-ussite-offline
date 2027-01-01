# v80.35 — Élèves hors des espaces réservés, contenu vérifié, écran allégé

> « Bilan de Nova Éducation : la base est solide, mais il y a trop d'éléments à
> l'écran. »

Huit demandes, huit réponses mesurées dans le code. Aucune donnée supprimée :
chaque correction **choisit** une valeur ou masque un élément, elle n'efface
rien.

---

## À corriger en premier

### 1. Les élèves n'ont pas accès aux espaces admin et enseignant

**Ce qui se passait.** Le routeur de `src/App.tsx` rendait `teacher`, `admin` et
`owner-hub` **sans aucun contrôle**. Le menu, lui, proposait « Espace
enseignant », « Admin & Qualité » et « Pare-feu & Antivirus » à **tous** les
comptes. Un élève pouvait donc :

- ouvrir l'atelier enseignant et **créer puis publier des questions et des
  fiches** dans son catalogue ;
- ouvrir le tableau de bord « Administrateur & Contrôle Qualité » ;
- ouvrir le centre de sécurité.

**Ce qui change.** Une seule règle, dans `src/lib/accessRoles.ts` (module
autonome, testé) :

| Rôle | Espace enseignant | Admin & Qualité | Centre de sécurité | Console Propriétaire |
| --- | :---: | :---: | :---: | :---: |
| `user` (élève, défaut) | ✗ | ✗ | ✗ | ✗ |
| `teacher` | ✓ | ✗ | ✗ | ✗ |
| `admin` | ✓ | ✓ | ✗ (v80.36) | ✗ |
| `owner` | ✓ | ✓ | ✓ | ✓ |

> **v80.36** — « La section Antivirus et Pare-feu ne doit être visible que dans
> le compte propriétaire. » La colonne « Centre de sécurité » est donc passée de
> `admin` à `owner` seul (voir [`ACCES-SECURITE-v80.36.md`](ACCES-SECURITE-v80.36.md)).

Le rôle est **arbitré comme le plan** : la fiche Cloud (`user_profiles.role`)
fait foi dès qu'elle a changé après la dernière modification locale ; une fiche
ancienne ne rétrograde personne ; un rôle `owner` **ne peut jamais** arriver par
une fiche (il vient uniquement de l'identité Propriétaire). Conséquence directe :
le bouton « rôle » de la console Propriétaire fonctionne enfin — il écrivait
déjà dans le Cloud, mais l'appareil de l'élève ne le lisait pas.

Trois verrous, dans cet ordre :

1. **menu** — les entrées réservées n'apparaissent que si la capacité est vraie
   (`capabilitiesFor`) ;
2. **routeur** — `canOpenScreen()` refuse avant le rendu ;
3. **écran** — `TeacherScreen` et `CommunityAdminScreen` vérifient encore une
   fois, au cas où ils seraient appelés directement.

Le refus est une carte calme (`StaffGate`) : « Espace enseignant — accès
réservé », ce que l'espace est, à qui il est ouvert, et un bouton de retour. Le
contenu réservé n'est jamais rendu, aucune donnée n'est touchée.

### 2. Les cours, QCM et annales annoncés existent et sont justes

Nouveau script : `npm run audit:contenu` (`scripts/content-audit.mjs`). Il ne
croit pas les chiffres du site : il **charge le catalogue réel** (compilé avec
esbuild, exécuté dans un processus isolé) et vérifie, pour chaque objet :

- 4 propositions distinctes, `correctIndex` valide, énoncé, explication
  (≥ 30 caractères), étapes de raisonnement ;
- matière, chapitre, fiche et examens qui **existent** ;
- aucun identifiant dupliqué, **aucun énoncé dupliqué dans une même matière** ;
- la bonne réponse n'est pas toujours à la même position ;
- chaque cours a de vraies sections (titre + contenu ≥ 40 caractères) ;
- chaque annale a ≥ 3 QCM existants, un examen, une matière, des chapitres
  existants, une durée positive, une année plausible ;
- les **100 000 chapitres de la vague lycée** — dont les cours et fiches sont
  construits à la demande (v80.16) — ont bien, matière par matière, leurs
  compagnons avec des identifiants identiques.

**Défauts trouvés, et corrigés :**

| Défaut mesuré | Correction |
| --- | --- |
| **880 QCM** citaient un examen inexistant (`bts-info`, `bts-commerce`, `concours-enam`, `bac-a5-langues`, `bac-b-economie`, `bac-e-maths-techniques`, `concours-administratif`) : ces questions existaient mais aucune session filtrée par examen ne pouvait les atteindre | les **7 parcours réels** sont déclarés (**115 → 122 examens**), avec niveau, matières et niveaux de classe |
| **1 annale** (`ann-med-svt-2023`) pointait vers `ch-svt-genetique`, chapitre absent du catalogue | reliée au chapitre réel de ses QCM : `ch-svt-mitose` |
| **1 annale** (`annale-bac-philo-2024`) ne contenait que **2 QCM** | complétée par trois QCM rédigés (Spinoza, Bergson, Descartes), avec explication et étapes → **5 QCM** |
| **23 116 énoncés** revenaient **deux fois dans la même matière** (500 chapitres pour ~250 thèmes dans la vague v44) : la même question posée deux fois dans le parcours d'un élève | le thème de la question reçoit un qualificatif croissant (niveau, matière, chapitre) **seulement** quand il faut le distinguer → **0 doublon intra-matière** |

Résultat de l'audit, publié dans
[`docs/AUDIT-CONTENU-v80.35.md`](AUDIT-CONTENU-v80.35.md) :
**250 matières · 250 000 chapitres · 150 000 cours · 150 000 fiches ·
150 148 QCM · 149 075 flashcards · 9 570 annales · 122 examens**, aucun défaut.

### 3. « Pare-feu & Antivirus » retiré pour les utilisateurs simples

L'entrée de menu et le bouton « Bouclier 14 feux » du bandeau ne sont plus
affichés qu'au **Propriétaire** (élargi un temps aux comptes **admin** en v80.35,
resserré en v80.36). L'écran lui-même est protégé par le même verrou : un compte
non autorisé qui tenterait de l'ouvrir reçoit la carte « Pare-feu & Antivirus —
accès réservé ». Rien d'autre ne change pour lui : la
politique de confidentialité et l'écran « Confidentialité & Accès » restent
accessibles à tous.

---

## Ensuite

### 4. Bannières d'installation et de mise à jour réduites

- elles ne s'affichent **plus sur chaque écran** : uniquement sur le tableau de
  bord (mobile pour l'installation), là où l'élève commence sa journée ;
- **une seule ligne** chacune : icône, texte tronqué, bouton, fermeture ;
- le détail (taille de l'APK, progression, vérification, guide) reste sur la page
  de téléchargement et dans la fenêtre « Mettre à jour » ;
- dans l'APK, la bannière d'installation reste muette (aucune invitation à
  télécharger l'application qu'on utilise).

### 5. Doublons du menu supprimés

| Avant | Après |
| --- | --- |
| « Favoris » + « Notes personnelles » (même écran, deux onglets) | **« Favoris & Notes »** |
| « Stockage appareil » + « Synchronisation » (même écran) | **« Stockage & synchronisation »** |
| « Espace enseignant », « Admin & Qualité », « Pare-feu & Antivirus » proposés à tous | groupe **« Réservé au personnel »**, visible seulement des comptes concernés |
| « Télécharger l'app » et « Synchronisation » répétés dans le tiroir mobile | retirés : le menu les propose déjà une seule fois |

### 6. Autorisations demandées après la première session, sans autre marque

La fenêtre s'ouvrait **1,8 s après la connexion**, donc avant tout usage : on
demandait une permission à quelqu'un qui n'avait encore rien fait. Elle attend
désormais la **première session terminée**, s'ouvre une seule fois par appareil,
et **jamais pendant un examen en mode verrouillé**. Le texte ne compare plus
l'application à un autre produit : « Ta première session est terminée : c'est le
bon moment pour choisir. […] aucune n'est obligatoire, et un refus ne bloque
rien. » Les mentions de l'autre application ont aussi disparu du rappel de série.

### 7. Les « 0 » remplacés par une invitation à commencer

Un tableau de bord neuf affichait « 0 % », « 0 min », « 0 questions à revoir »,
« 0/5 parcours », « 0 prêts », « 0 note(s) » et « 0 jours réguliers » — sept
zéros d'affilée, lus comme un constat d'échec alors que rien n'a commencé.

| Mesure | Avant | Après (aucune donnée) |
| --- | --- | --- |
| Taux de réussite | `0 %` | **À mesurer** — « Ta première session donnera ton taux » |
| Temps de révision | `1 min` (arrondi du minimum) | **À démarrer** |
| Questions à revoir | `0` | **Rien à revoir** — « Tes erreurs apparaîtront ici » |
| Flashcards du jour | `0` | **Aucune due** — « Révise une fiche » |
| Parcours guidés | `0/5` | **À choisir** |
| Série (bandeau) | `0` | `—` + « lance ta série » |
| Téléchargements | `0 prêts` | **À télécharger** |
| Notes | `0 note(s)` | **Aucune note** |

Dès qu'une donnée existe, c'est la donnée qui s'affiche (testé).

### 8. « Objectif : 95 % » précisé, alignement corrigé

Le bandeau dit maintenant **« Objectif de score : 95 % (19/20) »** : le score est
nommé, sur 100, et converti sur 20 (l'échelle des copies). Même formulation sur
l'écran Statistiques, et la ligne d'objectif du graphique s'écrit
« Objectif 95 % ».

Alignements corrigés :

- cartes de mesure (tableau de bord **et** statistiques) : `flex h-full
  flex-col`, valeur sur une hauteur réservée (`min-h-[2.1rem]`), explication
  poussée en bas (`mt-auto`) — cinq cartes de même hauteur, même quand une
  valeur passe sur deux lignes ;
- en-têtes de cartes alignés en haut (`items-start justify-between gap-2`), icône
  qui ne se comprime plus ;
- titres de matières limités à deux lignes (`line-clamp-2 min-h-[2.5rem]`) : une
  matière au nom long ne décale plus les trois autres cartes de sa rangée ;
- pastille « langues » et titres de la carte « Prochaine session » restent sur
  une seule ligne (`leading-6`, `shrink-0`).

---

## Contrôles

- `tests/accesEspacesV8035.test.mjs` — **11 tests** : règle des quatre rôles,
  rôle non forgeable, priorité Cloud identique au plan, annonces d'ouverture et
  de fermeture, présence des trois verrous, absence de « Pare-feu » dans le menu
  commun, unicité des entrées de menu.
- `tests/interfaceSobreV8035.test.mjs` — **9 tests** : bannières sur une ligne et
  seulement sur le tableau de bord, autorisations après la première session,
  aucune autre application citée, invitations à la place des zéros, objectif
  « 95 % (19/20) », hauteurs de cartes.
- `tests/contenuAuditV8035.test.mjs` — **7 tests**, dont l'**audit complet** du
  catalogue lancé en CI.
- `npm test`, `npx tsc -b`, `npm run build`, `npm run audit:contenu`,
  `node scripts/verify-apk.mjs` : voir la conclusion de la version.

## Version et APK

- `APP_VERSION` **80.35**, `APP_VERSION_CODE` **143**, `APP_RELEASE_ID` **v80.35** ;
- APK **143 / 80.35** — **3 836 324 octets**,
  SHA-256 `542b7aa5e659f884a9c0d7624f80af6daf77d0996a437f3ee126b62db2e6037f` ;
- même certificat que la v80.34 : installation par-dessus, **sans désinstallation
  donc sans perte** ;
- cache `reussite-offline-secure-v143-1` ;
- aucun changement de schéma Supabase : la colonne `role` de `user_profiles`
  existait déjà et `owner_update_user` l'écrivait déjà.
