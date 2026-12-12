# Analyse complète de l’application — état au 22/11/2026 (v78.0)

> Audit technique du dépôt `R-ussite-offline` : architecture, performance, sécurité,
> qualité, accessibilité, produit. Toutes les mesures ci-dessous ont été **faites
> sur ce dépôt** (commandes fournies en annexe) ; là où une extrapolation est
> nécessaire, c’est dit explicitement. Rien n’est inventé : les chiffres sont
> reproductibles et les points faibles ont un chemin de correction.

---

## 1. Résumé exécutif

L’application est **solide sur le fond** (contenu énorme, hors-ligne réel, RLS
côté serveur, 95 tests, distribution web + APK) mais elle a **un plafond
technique qui la bride sur le terrain** : environ **2,6 Mo compressés** et
**600 000 objets** chargés avant le premier écran utile, soit un démarrage lent
sur 3G et un risque de saturation mémoire sur les téléphones d’entrée de gamme.

Quatre corrections comptent plus que dix nouvelles matières :

1. **Charger le catalogue à la demande** (index léger + contenu par matière) ;
2. **Fermer la porte des empreintes** : `password_hash` lisible et modifiable par
   le client, et aucune unicité sur l’adresse dans `user_profiles` ;
3. **Rendre les téléchargements honnêtes** (aujourd’hui simulés) ;
4. **Ne plus exporter les empreintes de mot de passe** dans l’export personnel.

| Domaine | Note | Constat en une ligne |
| --- | --- | --- |
| Contenu pédagogique | ★★★★★ | 250 matières, 150 000 chapitres, 150 145 QCM, 115 examens |
| Hors-ligne | ★★★★☆ | PWA + APK réellement autonomes, SW bien pensé |
| Performance de démarrage | ★★☆☆☆ | 7,43 Mo bruts / 2,63 Mo gzip préchargés, 1 Go de tas |
| Architecture front | ★★☆☆☆ | `AppContext.tsx` : 5 351 lignes, 103 `useCallback`, valeur non mémoïsée |
| Sécurité serveur | ★★★☆☆ | RLS partout, verrouillage 8 essais/10 min… mais empreintes exposées par colonne (P0-5) |
| Sécurité locale | ★★☆☆☆ | « Chiffrement » AES dont la clé est **dans le code** |
| Qualité / tests | ★★☆☆☆ | 95 tests utiles mais 6 modules sur 49, aucune CI, aucun test d’écran |
| Accessibilité | ★★☆☆☆ | 458 `onClick`, **1** `tabIndex`, aucun piège de focus |
| Produit / confiance | ★★★☆☆ | Excellentes idées, quelques promesses qui ne tiennent pas l’examen |

---

## 2. Méthode et mesures

| Mesure | Valeur | Comment |
| --- | --- | --- |
| Poids des sources | **9,7 Mo** (dont 7,3 Mo de données) | `du -sh src src/data` |
| Fichiers | 62 `.tsx`, 247 `.ts`, 32 écrans, 49 modules `lib/` | `find`/`ls` |
| **Préchargement au 1er écran** | **45 fichiers, 7,43 Mo bruts, 2,63 Mo gzip** | liens `modulepreload` de `dist/index.html` + `gzip -c` |
| Entrée JS | `index-*.js` : 1,48 Mo brut / **445 Ko gzip** | `stat` + `gzip` |
| HTML | 44 Ko, dont **34 Ko sur une seule ligne** (logo PNG en base64) | `awk '{print length}' index.html` |
| Catalogue instancié | 150 000 chapitres + 150 000 cours + 150 000 fiches + 150 145 QCM + 115 examens | `esbuild` + import Node de `src/data/index.ts` |
| **Tas après import du catalogue** | **1 073 Mo** (`heapUsed`, GC forcé) | `node --expose-gc` (voir annexe) |
| **Évaluation du module de données** | **≈ 14,7 s** dans Node | idem (un navigateur mobile sera plus lent, pas plus rapide) |
| `AppContext` | 5 351 lignes, 6 `useState`, 26 `useEffect`, **103 `useCallback`** | `wc` + `grep` |
| Persistance | JSON complet + sceau SHA-256, **débounce 250 ms, à chaque changement d’état** | `AppContext.tsx:1058` |
| Tests | 95 assertions dans 6 fichiers, **0 test d’interface, 0 E2E, 0 CI** | `tests/`, `.github` absent |
| Accessibilité (statique) | 107 `<input>` / 101 `<label>`, 458 `onClick`, 1 `tabIndex`, 6 `focus-visible`, 155 attributs `aria-*` | `grep -ro` |
| Base Supabase | 18 tables, **RLS active partout**, 4 fonctions `SECURITY DEFINER` sensibles | `pg_class` / `pg_policies` / `pg_proc` |
| Poids de `dist/` | 38 Mo, dont **26 Mo d’APK** (7 versions) | `du -sh dist/downloads` |

> ⚠️ Les chiffres mémoire/temps viennent de Node sur la même source TypeScript
> bundlée : ils ne sont pas transposables au millième dans un WebView Android,
> mais l’ordre de grandeur (centaines de Mo, secondes de calcul) est structurel,
> pas accidentel.

---

## 3. Cartographie

```
index.html (splash + boot.js)          → 44 Ko, logo 25 Ko en base64
  └─ main.tsx
      └─ AppProvider (AppContext, 5 351 lignes)
          ├─ src/data/index.ts  → 40 chunks « data-* » (5,36 Mo bruts) tous préchargés
          ├─ 32 écrans en React.lazy (bon point)
          └─ Layout + CookieConsentBanner
Services
  ├─ /api/supabase.mjs   proxy filtrant + quota 50 req/min/IP (Vercel, Node)
  ├─ Supabase (18 tables, RLS)  + fonctions SQL login_or_provision, is_owner…
  ├─ Service Worker (public/sw.js) : navigation réseau-d’abord, assets cache-first
  └─ services/account_service (v78.0) : service Elixir de réconciliation
Distribution
  ├─ Vercel (site + PWA)  └─ GitHub Releases (APK signés v2+v3)
```

Le flux hors ligne est cohérent : tout l’état vit dans IndexedDB (`reussite-offline-db`),
le Cloud est un miroir optionnel, et le service worker ne met jamais en cache les
routes `/api/` ni les APK (`public/sw.js:169-190`). C’est bien pensé.

---

## 4. Ce qui va bien (à préserver absolument)

1. **Le hors-ligne est réel**, pas un argument marketing : catalogue embarqué,
   inscription et connexion locales, file de synchronisation, reprise au retour
   du réseau (`AppContext.tsx:2008-2015`).
2. **Les écrans sont chargés à la demande** (`App.tsx:7-45`) : le réflexe est bon,
   il reste à l’appliquer aux **données**.
3. **La sécurité côté serveur est sérieuse dans son principe** : RLS sur les
   18 tables, politique par ligne sur `user_profiles`
   (`owner_uid = auth.uid() OR is_owner()`), verrouillage après 8 échecs en
   10 minutes (`login_or_provision`), `_set_temp_password` réservé à
   `service_role`, hachage bcrypt par GoTrue pour les comptes migrés.
   ⚠️ La protection **par colonne** manque encore : voir P0-5.
4. **Le proxy `/api/supabase`** avec liste blanche d’en-têtes, quota et refus des
   motifs d’attaque est une défense en profondeur utile.
5. **Les en-têtes HTTP sont stricts** (`vercel.json`) : CSP, HSTS, `frame-ancestors 'none'`,
   `Permissions-Policy`, COOP/CORP.
6. **La validation zod centralisée** (`src/lib/validation.ts`, 95 tests) évite les
   entrées douteuses, et `dangerouslySetInnerHTML`/`eval` sont absents du code réel.
7. **La documentation est exceptionnellement fournie** (`docs/`, README de 132 Ko) :
   rare et précieux pour la reprise.
8. **Le service worker ne casse pas les téléchargements** et sert toujours un
   `index.html` de secours hors ligne.

---

## 5. Problèmes, par priorité

### P0 — À corriger avant toute nouvelle fonctionnalité

#### P0-1. Le catalogue entier est chargé et instancié avant le premier écran

**Constat mesuré.** `dist/index.html` demande **45 fichiers (7,43 Mo bruts,
2,63 Mo gzip)** avant l’exécution de la première ligne d’interface. Le module
`src/data/index.ts` construit ensuite **600 000 objets** : 150 000 chapitres,
150 000 cours, 150 000 fiches, 150 145 questions, avec `map` + *spread* sur
chacun. Mesure : **1 073 Mo de tas** et **≈ 14,7 s** d’évaluation.

**Impact.** Sur un Android d’entrée de gamme (2 Go de RAM, WebView limité),
c’est le scénario classique de plantage « page morte » ou de démarrage de
plusieurs minutes ; sur 3G tchadienne, 2,6 Mo représentent ≈ 1 minute de
téléchargement *à chaque fois que le cache est vidé*. C’est le premier facteur
d’abandon, très loin devant le contenu.

**Correctif (par ordre de rendement).**

1. **Séparer l’index du contenu** : un fichier `catalog-index.json` (250 matières,
   115 examens, compteurs, titres de chapitres) ≈ 150–300 Ko gzip, chargé au
   démarrage ; le détail d’une matière (cours, fiches, QCM) est chargé **à
   l’ouverture de cette matière**, via `import()` dynamique.
2. **Ne plus matérialiser les listes dérivées** : `CHAPTERS.map(...)` au chargement
   du module devient une fonction `getChapters(subjectId)` avec cache LRU par
   matière. Les compteurs affichés (« 600 chapitres ») viennent de l’index.
3. **Générer les textes à la demande** : les 150 000 chapitres sont déjà produits
   par des générateurs (`buildSubjectMega50`, `mergeMegaBundles`) à partir de
   tables littérales ; garder la table, produire l’objet au moment de l’affichage.
4. **Budget à tenir** : première page utile **< 400 Ko gzip**, tas **< 150 Mo**,
   interaction possible **< 2,5 s** sur un profil 3G bridé.

**Effort estimé.** 5 à 8 jours (le découpage Vite existe déjà, `vite.config.ts:47-90`,
il faut déplacer la frontière index/contenu et adapter les écrans qui lisent
`CHAPTERS` globalement).

#### P0-2. Aucune barrière d’erreur : une exception = écran blanc

**Constat.** Aucun `ErrorBoundary`, aucun `componentDidCatch` dans `src/`
(`grep` : 0 résultat), alors que le code fait 173 `try/catch` et manipule des
données volumineuses.

**Impact.** Un `undefined` dans un écran, une donnée IndexedDB corrompue ou un
`QuotaExceededError` et l’élève voit une page blanche — sans message, sans
recours, avec l’impression que l’application est cassée.

**Correctif.** `ErrorBoundary` global + par écran (`Suspense` déjà en place),
écran de secours proposant « Recharger », « Ouvrir le tableau de bord »,
« Exporter mes données », et journalisation locale de l’erreur (50 dernières)
consultable dans *Centre de sécurité*.

**Effort.** 0,5 jour.

#### P0-3. Les « téléchargements » sont simulés

**Constat.** `downloadItem` (`AppContext.tsx:3334-3377`) affiche 15 % → 40 % → 75 %
→ 100 % avec `setTimeout`, puis écrit **uniquement des métadonnées**
(`DownloadedItem: id, titre, taille, date`). Aucun octet n’est téléchargé : le
contenu est déjà dans le bundle. Pire, l’action **exige d’être en ligne**
(`if (!isOnline) return`) pour « télécharger » ce qui est déjà sur l’appareil.

**Impact.** Défiance à la première vérification (un utilisateur qui coupe le
réseau constate que tout fonctionne… donc que le bouton ne servait à rien), et
friction inutile pour l’élève hors ligne.

**Correctif.** Deux options honnêtes, à choisir selon P0-1 :

- **si le contenu reste embarqué** : remplacer par un état « Disponible hors
  ligne » avec la taille réelle de la matière, et supprimer la fausse barre ;
- **si P0-1 est fait** : le bouton devient un vrai téléchargement (fetch du chunk
  de la matière) avec progression réelle, vérification de taille et espace requis.

**Effort.** 0,5 jour (option 1) / 1,5 jour (option 2, après P0-1).

#### P0-4. L’export « Mes données » contient les empreintes de mot de passe

**Constat.** `exportUserData` (`AppContext.tsx:3998-4010`) écrit `profile: activeProfile`
en clair. Or `UserProfile` contient `passwordHash` (`types/index.ts:199`) et
`twoFactor` (empreintes de PIN et codes de secours). Le fichier est présenté
comme « export de tes données », donc destiné à être conservé, envoyé, imprimé.

**Impact.** Un fichier partagé (mail, drive, clé USB) livre de quoi casser les
mots de passe hors ligne (PBKDF2 120 000 itérations, cf. P1-3) et contourner la
double authentification.

**Correctif.** Réutiliser la logique déjà écrite pour l’export d’audit
(`src/lib/accountAuditExport.ts`, qui liste les clés publiques) : remplacer
`profile` par une projection sans `passwordHash`, `twoFactor`, `googleSub`,
`mfa*`. Faire un test qui échoue si un secret réapparaît.

**Effort.** 1 à 2 heures.

#### P0-5. `user_profiles` : empreintes lisibles par le client et adresses non uniques

**Constat (vérifié sur la base de production, pas une hypothèse).**

| Élément | État observé |
| --- | --- |
| Contrainte d’unicité sur l’adresse | **aucune** (`pg_constraint` sur `user_profiles` : 9 contraintes, aucune sur `email`) |
| Politique d’INSERT | `owner_uid = auth.uid()` **seulement** : l’adresse insérée n’est pas liée au porteur du jeton |
| Droits `authenticated` | **`SELECT` et `UPDATE` accordés sur `password_hash`, `mfa_pin_hash`, `mfa_recovery_hashes`, `mfa_secret_encrypted`** |
| `login_or_provision` | lit `select … where lower(email)=… **limit 1**` (sans `order by`) puis crée une identité GoTrue avec le mot de passe fourni |
| Exposition actuelle | 9 profils, 9 adresses distinctes, **2 profils hérités sans identité GoTrue** |

**Chaîne de risque** (déduite du schéma et du code, non exécutée en production
pendant l’audit) : un client `authenticated` peut insérer une ligne
`user_profiles` avec **n’importe quelle adresse**, `owner_uid = auth.uid()` et un
`password_hash` qu’il choisit. Sur un compte hérité (sans identité GoTrue),
`login_or_provision` peut retenir cette ligne (`limit 1` sans tri), valider le
mot de passe de l’attaquant, **créer l’identité GoTrue avec ce mot de passe** et
revendiquer les lignes de l’adresse (`claim_account_rows`). L’attaquant obtient
alors une session légitime sur l’adresse visée. Variante plus simple : occuper
l’adresse d’un futur élève avant son inscription, ce qui le bloque
(`no_cloud_account` / `invalid_credentials`) et capture les données Cloud que
d’anciennes versions avaient déjà déposées sous cette adresse.

Par ailleurs, `SELECT` sur `password_hash` permet à **tout porteur du jeton d’un
compte** de récupérer l’empreinte PBKDF2 de ce compte en une requête PostgREST,
donc de la casser hors ligne — et au **propriétaire**, via `is_owner()`, de lire
celles de tout le monde.

**Pourquoi ce n’est pas corrigé dans cette version.** Le client lit et écrit
`password_hash` dans son flux de synchronisation (`supabaseSync.ts:248-288,
340, 1070, 1140, 1398`) : révoquer les colonnes sans toucher l’application casserait
l’inscription et la restauration. C’est donc une migration en trois temps.

**Correctif proposé.**

*Étape 1 — fermeture immédiate, sans changer l’application (0,5 j, à tester en
préproduction) :*

```sql
-- (a) une seule ligne par adresse : plus de « ligne fantôme » prioritaire
create unique index if not exists user_profiles_email_unique
  on public.user_profiles (lower(email)) where email is not null;

-- (b) l'adresse insérée doit être celle du porteur du jeton
--     (ou le propriétaire, qui restaure des comptes)
drop policy if exists user_profiles_own_insert on public.user_profiles;
create policy user_profiles_own_insert on public.user_profiles
  for insert to authenticated
  with check (
    owner_uid = auth.uid()
    and (
      is_owner()
      or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
```

*Étape 2 — l’empreinte quitte la portée du client (2 j) :* écrire
`password_hash` uniquement par une fonction `SECURITY DEFINER`
`set_legacy_password_hash(p_hash text)` qui vérifie `auth.jwt()->>'email'`,
n’écrit **que si la colonne est vide**, puis `revoke select, update
(password_hash, mfa_pin_hash, mfa_recovery_hashes, mfa_secret_encrypted)
on public.user_profiles from authenticated, anon`. Adapter la synchronisation
pour ne plus jamais lire ces colonnes (un booléen `has_password` suffit).

*Étape 3 — sortie du mode hérité (1 j + accompagnement) :* forcer la migration
des **2 comptes restants** vers GoTrue (réinitialisation par e-mail), puis
supprimer `_set_temp_password`, `login_or_provision` et la colonne
`password_hash`. À ce moment-là, l’authentification ne repose plus que sur
GoTrue (bcrypt) et il n’y a plus d’empreinte à voler.

**Effort total.** 3,5 jours, dont 0,5 jour pour l’étape 1.

---

### P1 — À planifier dans les deux prochains cycles

#### P1-1. `AppContext` monolithique : chaque changement re-rend toute l’application

**Constat.** Un seul contexte de 5 351 lignes, une valeur construite en **objet
littéral** (`AppContext.tsx:5150-5320`), donc une nouvelle référence à chaque
rendu : tous les consommateurs se re-rendent quand un toast apparaît, quand un
compteur de synchronisation bouge ou quand on tape dans un champ.

**Impact.** Saccades sur mobile, batterie, et surtout une **dette** : personne ne
peut modifier un écran sans risquer d’en casser un autre.

**Correctif.** Découper en 4 contextes/stores : `auth` (profils, session, 2FA),
`catalog` (données + index), `progress` (sessions, notes, favoris, plan),
`ui` (écran, toasts, modales). Mémoïser chaque valeur (`useMemo` avec dépendances
explicites) et extraire les 103 `useCallback` par domaine dans des hooks
(`useAuth()`, `useProgress()`…). Cible : aucun écran ne se re-rend sur un toast.

**Effort.** 4 à 6 jours, faisable par tranches (commencer par `ui` + `progress`).

#### P1-2. Le « chiffrement au repos » n’a pas de clé secrète

**Constat.** `getVaultAesKey()` (`securityFirewall.ts:623-628`) dérive la clé AES-256
de la chaîne constante `reussite-offline-aes256-vault::<origin>`. La clé est donc
**la même pour tout le monde et publique** (elle est dans le bundle).

**Impact.** L’AES-GCM n’apporte ici qu’une obfuscation : un attaquant qui lit
IndexedDB décrypte en 10 lignes de code. Ce n’est pas une faille distante, mais
**la promesse « chiffré » est fausse** et c’est exactement le genre d’écart qu’un
audit ou un store refusera.

**Correctif.** Clé aléatoire par appareil, stockée dans le **Keystore Android**
via un pont natif (ou, sur le Web, enveloppée par une clé dérivée d’un secret
utilisateur non stocké / d’un authentificateur WebAuthn). À défaut, renommer
honnêtement : « stockage local scellé (intégrité) », sans revendiquer la
confidentialité.

**Effort.** 2 à 3 jours (pont natif) / 0,5 jour (renommage honnête + doc).

#### P1-3. Paramètres de sécurité locaux sous les recommandations 2026

- **PBKDF2-SHA256 à 120 000 itérations** (`securityFirewall.ts:537-560`) : la
  recommandation OWASP 2023 pour ce KDF est **600 000**. Un mot de passe court
  tient en quelques heures sur GPU.
- **2FA maison** : code PIN et codes de secours gérés par l’application
  (`twoFactor.ts`), pas de TOTP (RFC 6238) ni de passkey. Un PIN 6 chiffres
  vaut moins qu’un second facteur.
- **Hachage dans le thread principal** : 120 000 tours PBKDF2 bloquent l’UI à
  chaque connexion locale (visible sur mobile). Un Web Worker suffit.

**Correctif.** 600 000 itérations (ou Argon2id en WASM), dérivation dans un
worker, migration transparente des empreintes existantes au prochain login
(le préfixe contient déjà le nombre d’itérations, `verifyPasswordPBKDF2` sait
relire l’ancien format). Ajouter TOTP en option et pousser les passkeys.

**Effort.** 2 jours + 3 jours (TOTP/passkeys).

#### P1-4. Aucune intégration continue, couverture étroite

**Constat.** Pas de `.github/workflows`. Les 95 tests (6 fichiers) ne portent que
sur `validation`, `proxy`, `endpoint`, `aiReader`, `accountRestore`,
`accountAuditExport` — soit **6 modules sur 49**. Aucun test de composant, aucun
E2E, et les 5 351 lignes de `AppContext` ne sont pas testées.

**Impact.** Une régression sur l’inscription, la persistance ou la restauration
de compte n’est détectée qu’en production, chez l’élève.

**Correctif.**

1. Workflow GitHub Actions sur chaque PR : `npx tsc -b`, `npm test`,
   `npm run service:test`, `npm run test:elixir`, `npm run build`.
2. `vitest` + `@testing-library/react` pour 8 tests d’écran critiques
   (inscription hors ligne, connexion, ouverture d’un cours, QCM + correction,
   rechargement avec persistance, export, verrouillage 2FA, quota plein).
3. Un E2E Playwright *smoke* (5 parcours) sur le build de production.
4. `npm audit --audit-level=high` + Dependabot.

**Effort.** 2 jours pour la CI et les tests d’écran, 1 jour pour l’E2E.

#### P1-5. Accessibilité : la navigation clavier est quasi inexistante

**Constat.** 458 `onClick`, **1** `tabIndex`, 6 `focus-visible`. Les cartes de
matière, les chapitres et les réponses de QCM sont des `div` cliquables : ni
focusables, ni activables au clavier, ni annoncés par un lecteur d’écran. Les
modales (`PlanModal`, `AiReaderConsentDialog`) n’ont pas de piège de focus.
8 `alt` pour 9 images.

**Correctif.** `eslint-plugin-jsx-a11y`, conversion des `div onClick` en
`<button>` (ou `role="button"` + `tabIndex=0` + `onKeyDown`), piège de focus et
retour du focus dans les 4 modales, contrastes vérifiés en mode sombre,
`aria-live` sur les toasts. Cible : zéro violation axe sur les 8 écrans
principaux.

**Effort.** 3 jours.

#### P1-6. Aucune visibilité sur les erreurs en production

**Constat.** Pas de remontée d’erreur (ni Sentry, ni équivalent). En cas de bug
sur un appareil précis, personne ne le sait.

**Correctif.** Collecte **locale** d’abord (ring buffer de 50 erreurs, visible
dans le Centre de sécurité), puis envoi **opt-in** et agrégé (sans contenu
pédagogique, sans identité) vers une fonction Vercel. Compatible avec la règle
« aucune collecte sans consentement ».

**Effort.** 1,5 jour.

---

### P2 — Améliorations utiles, sans urgence

| # | Sujet | Constat | Correctif | Effort |
| --- | --- | --- | --- | --- |
| P2-1 | Consentement IA | `aiAssistanceConsent: true` par défaut (`AppContext.tsx:261`) alors que la règle projet exige un **opt-in explicite** ; le lecteur IA, lui, demande bien l’accord (`aiReader.ts:21`) | passer le défaut à `false`, unifier les deux consentements dans un seul écran | 0,5 j |
| P2-2 | « Console propriétaire » : catalogue complet | `downloadFullOfflineCatalog` ajoute **≈ 310 000 entrées** dans `downloadedItems` puis les persiste (JSON de plusieurs dizaines de Mo) | remplacer par un drapeau `catalogFullyBundled: true` | 1 h |
| P2-3 | Persistance à chaque frappe | état entier sérialisé + sceau SHA-256 toutes les 250 ms | écritures par tranche (`sessions`, `notes`, `profiles`), sceau incrémental | 1,5 j |
| P2-4 | Synchronisation sans escalade | 3 tentatives espacées de 450 ms puis abandon (`supabaseSync.ts:964-985`) ; pas de file persistante avec backoff | outbox IndexedDB + backoff exponentiel + clés d’idempotence | 2 j |
| P2-5 | Poids du dépôt et du build | `dist/downloads` = **26 Mo** (7 APK) ; `public/downloads` idem dans Git | ne garder que les 3 dernières versions, le reste en Releases | 0,5 j |
| P2-6 | HTML d’entrée | 34 Ko sur une seule ligne : logo PNG 25 Ko en base64, non caché séparément | servir `/logo.png` (immutable, caché) et alléger le splash | 1 h |
| P2-7 | CSP | `style-src 'unsafe-inline'`, `connect-src ... cdn.jsdelivr.net` alors que seul le lien miroir APK est concerné | nonces de style, retirer jsdelivr du `connect-src` | 0,5 j |
| P2-8 | `lang` et RTL | interface 100 % française alors que le catalogue est multilingue (arabe notamment) ; aucun `dir` | extraire les chaînes, `lang` par leçon, `dir="rtl"` pour l’arabe | 5 j (progressif) |
| P2-9 | Recherche globale | 250 matières et 150 000 chapitres, mais aucune recherche unifiée hors filtres de bibliothèque | index inversé hors ligne (titres + notions), palette ⌘K | 2 j |
| P2-10 | Qualité de code | aucun ESLint/Prettier, 4 `any`, 4 `TODO` | config ESLint + `typescript-eslint` + Prettier en CI | 0,5 j |
| P2-11 | PWA | plafond de 400 entrées de cache ; pas de `navigator.storage.persist()` | demander la persistance après 2 sessions, quota par type d’asset | 0,5 j |
| P2-12 | Proxy Vercel | quota **en mémoire par instance** (`api/supabase.mjs:41-77`) : non partagé entre lambdas ; chaque appel Supabase passe par une fonction Node (latence + coût) | soit quota Postgres systématique (table `rate_limit_buckets` déjà là), soit appels directs Supabase + RLS | 1 j |
| P2-13 | Discours produit | « 28 systèmes de sécurité », « pare-feu » côté client, « IA » pour un générateur de textes à règles | renommer honnêtement ; la sécurité réelle est RLS + serveur | 0,5 j |
| P2-14 | Service de comptes | file **en mémoire** (v78.0) : un redémarrage perd les demandes en cours | Oban + Postgres quand le service sera déployé | 3 j |
| P2-15 | Observabilité produit | aucune mesure d’usage (même consentie) : impossible de savoir quelles matières sont ouvertes | compteurs agrégés opt-in, tableau de bord propriétaire | 1 j |

---

## 6. Plan proposé (3 sprints)

**Sprint A — « ça démarre vite et ça ne casse pas » (≈ 9 jours)**
P0-1 (index + chargement par matière), P0-2 (ErrorBoundary), P0-4 (export sans
secret), **P0-5 étape 1** (unicité de l’adresse + politique d’INSERT), P1-4
(CI minimale). Objectif mesurable : première page utile
< 400 Ko gzip, tas < 150 Mo, un échec d’écran ne laisse plus de page blanche.

**Sprint B — « ça inspire confiance » (≈ 7 jours)**
P0-3 (téléchargements honnêtes), P1-2/P1-3 (clé réelle ou vocabulaire honnête +
600 000 itérations), P2-1 (consentement IA), P2-13 (discours produit), P1-6
(erreurs visibles localement).

**Sprint C — « ça tient dans le temps » (≈ 9 jours)**
P1-1 (découpage de `AppContext`), P1-5 (accessibilité), tests d’écran + E2E,
P2-3/P2-4 (persistance et synchronisation incrémentales).

À éviter tant que A n’est pas fait : ajouter des matières (le catalogue pèse déjà
trop lourd), ajouter des « systèmes de sécurité » côté client (théâtre), ajouter
des écrans (32 aujourd’hui, aucun test d’écran).

---

## 7. Budgets à vérifier automatiquement (proposition)

| Indicateur | Seuil d’alerte | Seuil bloquant |
| --- | --- | --- |
| Préchargement 1er écran (gzip) | 500 Ko | 800 Ko |
| Chunk d’entrée (gzip) | 350 Ko | 500 Ko |
| Évaluation du module de données | 300 ms | 800 ms |
| Tas après démarrage | 120 Mo | 200 Mo |
| Fichiers `dist/` | 60 | 100 |
| Violations axe (8 écrans) | 0 | > 0 |
| Tests échoués | — | > 0 |

Ces seuils sont faciles à instrumenter : un script Node qui lit `dist/index.html`
et les tailles gzip (déjà écrit dans cet audit) suffit pour les trois premiers.

---

## 8. Annexes — reproduire les mesures

```bash
# 1. Poids réellement préchargé au premier écran
python3 - <<'PY'
import re, os, subprocess
html = open('dist/index.html').read()
files = set(re.findall(r'href="(/assets/[^"]+)"', html) + re.findall(r'src="(/assets/[^"]+)"', html))
raw = sum(os.path.getsize('dist'+f) for f in files)
gz  = sum(len(subprocess.run(['gzip','-c','dist'+f],capture_output=True).stdout) for f in files)
print(len(files), 'fichiers', round(raw/1e6,2), 'Mo bruts', round(gz/1e6,2), 'Mo gzip')
PY

# 2. Catalogue instancié + tas (mesure du 22/11/2026 : 1 073 Mo, 14,7 s)
npx esbuild src/data/index.ts --bundle --format=cjs --platform=node \
  --outfile=.cache/data.cjs --log-level=error
node --expose-gc -e "
  const t=Date.now(); const m=require('./.cache/data.cjs');
  console.log('eval', Date.now()-t, 'ms', 'chapitres', m.CHAPTERS.length,
              'tas', (process.memoryUsage().heapUsed/1e6).toFixed(0), 'Mo');"

# 3. Accessibilité statique (approximatif, en attendant axe-core en CI)
echo "onClick: $(grep -ro 'onClick' src | wc -l)  tabIndex: $(grep -ro 'tabIndex' src | wc -l)"

# 4. Base : RLS et fonctions sensibles
#   select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
#    where n.nspname='public' and c.relkind='r';
#   select proname, prosecdef, proconfig, proacl from pg_proc where pronamespace='public'::regnamespace;
```

---

## 9. Conclusion

L’application n’a pas un problème de contenu — elle en a trop, chargé d’un coup.
Les trois chantiers du sprint A (index + chargement par matière, barrière
d’erreur, export sans secret) sont peu risqués, mesurables, et transforment
l’expérience sur le terrain bien plus sûrement qu’une nouvelle extension de
catalogue. Le reste (découpage du contexte, accessibilité, CI) est de la dette
ordinaire, mais elle est désormais chiffrée et priorisée.
