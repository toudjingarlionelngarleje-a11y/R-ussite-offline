# v78.2 — Socle qualité : CI, budgets, accessibilité

**Date :** 22 novembre 2026 · **Version :** 78.2 · **versionCode :** 90
**APK :** `public/downloads/reussite-offline-90.apk` — voir `app-release.json` pour la taille et l’empreinte
**Tests :** 112 applicatifs (+5) + 52 Elixir (23 service de comptes + 29 vérificateur) · `tsc -b` 0 erreur · build vérifié

Cette version ne change **aucune fonctionnalité visible** et **aucun contenu**.
Elle installe le filet qui manquait : l’audit v78.0 notait la qualité en
★★☆☆☆ parce qu’aucune vérification automatique ne protégeait les versions.

## 1. Une CI qui refuse une régression (audit : P1-4)

`.github/workflows/ci.yml` s’exécute à chaque poussée et à chaque pull request :

| Étape | Ce qui est vérifié |
| --- | --- |
| `npx tsc -b` | typage strict du projet complet (pas un `--noEmit` décoratif) |
| `npm test` | 112 tests applicatifs et de sécurité |
| `npm run build` | le paquet se construit réellement |
| `node --test tests/bootBudget.test.mjs` | poids, précache, absence de secret |
| `npm run service:test` + `npm run test:elixir` | 23 tests du service de comptes et 29 du vérificateur (exécutés sans Mix, `tools/account_audit/test.sh`) |

Les artefacts `dist` sont conservés 7 jours pour inspection.

## 2. Des budgets de démarrage vérifiés (nouveau)

`tests/bootBudget.test.mjs` transforme les mesures de l’audit en **plafonds
exécutables**. Il échoue si une version :

- dépasse **9,40 Mo** de JavaScript brut, **3,25 Mo** gzip, ou **100** fichiers ;
- laisse le morceau d’entrée `index-*.js` franchir **1 620 Ko** (ou 550 Ko gzip) ;
- publie une **carte de sources** ou un **jeton Supabase `service_role`** — les
  jetons trouvés dans le paquet sont **décodés** pour distinguer la clé `anon`
  (publique par conception) d’une clé privilégiée ;
- fait grossir le **précache** au-delà de **9,82 Mo**, ou référence un fichier
  absent du build ;
- réintroduit un **`eval()`**, un **`new Function()`** ou un
  **`dangerouslySetInnerHTML`** dans le code exécutable : cette règle AppSec est
  désormais vérifiée sur l’**arbre syntaxique** des sources (TypeScript), et non
  sur le paquet minifié — les leçons de sécurité citent légitimement ces
  expressions dans du texte.

Les seuils sont des **plafonds**, jamais des objectifs : ils valent la mesure de
cette version plus une petite marge. Les abaisser est toujours bienvenu.

## 3. Accessibilité : trois corrections concrètes

1. **Lien d’évitement** — au clavier, la première tabulation propose « Aller au
   contenu principal » et saute l’en-tête et les menus (`Layout`).
2. **Région principale nommée** — `<main id="contenu-principal" tabIndex={-1} aria-label="Contenu de l’écran">` :
   les lecteurs d’écran annoncent la zone de travail, et le lien d’évitement a
   une cible réelle.
3. **Réglage système respecté** — `@media (prefers-reduced-motion: reduce)` coupe
   les animations même quand l’option interne de l’application n’est pas activée.
   C’est le cas de la plupart des élèves migraineux ou sur appareil lent, qui ne
   cherchent pas ce réglage dans l’application.

## 4. Le chantier du démarrage est cadré, pas encore fait

`docs/PLAN-DEMARRAGE-v79.md` décrit précisément P0-1 : mesure de départ
(83 fichiers, 7,91 Mo, index 1 459 Ko, précache 9,14 Mo), cause exacte
(`src/data/index.ts` importe statiquement toutes les familles), principe,
**quatre lots livrables** et critères d’acceptation chiffrés.

C’est un refactor de 4 jours qui touche le cœur des données : il ne se tente
qu’avec la CI de cette version en place. Il fera l’objet de la v79.0.

## Vérifications

| Contrôle | Résultat |
| --- | --- |
| `npx tsc -b` | 0 erreur |
| `node --test tests/*.test.mjs` | **112 / 112** |
| `npm run service:test` | 23 / 23 |
| `npm run test:elixir` | 29 / 29 |
| `npm run build` | OK |
| `node --test tests/bootBudget.test.mjs` | 5 / 5 (budgets respectés) |
| APK | `versionCode 90`, signé v2 + v3 |
