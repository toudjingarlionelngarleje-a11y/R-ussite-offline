# v80.33 — Pourquoi le message s'affichait, et ce qui l'élimine

> Capture du 30 décembre 2026, application installée, écran d'accueil :
> deux bandeaux rouges **identiques et empilés** —
>
> « Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données
> restent sauvegardées sur cet appareil. »
>
> Demande : « Arranges ce problème, pourquoi le message s'affiche, trouve la
> cause et élimines là sans supprimer les données sauvegardées. »

## 1. D'où vient exactement cette phrase

Elle a été écrite à la main dans le contexte de l'application, à l'endroit où un
envoi vers Supabase échouait :

```ts
notify(`Erreur de synchronisation ${service} : ${result.errorMessage}. Tes données restent sauvegardées sur cet appareil.`);
```

Mesure faite sur le dépôt : **cette phrase n'existe plus comme code depuis la
v80.18**. On ne la trouve plus que dans trois commentaires qui racontent le
défaut (aucun `notify(...)` ne peut la produire). Autrement dit, la capture ne
peut pas venir d'un build récent : elle vient d'une **version installée plus
ancienne** (ou d'un ancien paquet encore servi par un cache).

Ce que la v80.18 avait déjà corrigé : la synchronisation **automatique** ne parle
plus (seule la pastille « Sync » informe), une synchronisation **demandée**
répond une phrase calme, et les reprises sont espacées (30 s → 10 min) au lieu de
boucler toutes les 1,5 s.

## 2. Pourquoi le message revenait deux fois

Deux causes cumulées, mesurées à l'époque :

1. **La boucle** : l'échec laissait la file de synchronisation pleine, l'effet de
   reprise relançait un envoi très souvent, et **chaque** échec ajoutait un
   bandeau — d'où deux bandeaux identiques empilés.
2. **Le jargon** : le nom du service et l'erreur brute étaient affichés à
   l'élève, alors que rien n'était perdu.

## 3. La cause du déclencheur, elle, restait

Même dans les versions récentes, un échec **réseau** (`Failed to fetch`) était
traité comme une *erreur de synchronisation* : l'application passait la pastille
en erreur et, sur une synchronisation demandée, affichait un bandeau. Or un
téléphone qui sort de veille, change de réseau ou traverse une zone faible rate
très souvent **le premier** appel — puis réussit le second. Ce n'était donc pas
une panne, seulement un accident de réseau.

## 4. Ce que fait la v80.33 — trois verrous

### Verrou 1 — aucun texte technique ne peut atteindre l'écran

`safeToastText()` est appliqué dans `notify()`, donc à **tous** les bandeaux de
l'application, quel que soit l'appelant :

| Texte demandé | Ce que l'élève voit |
| --- | --- |
| « Erreur de synchronisation Supabase : Erreur réseau Supabase… » | « Action impossible pour le moment. Tes données restent enregistrées sur cet appareil : un nouvel essai se fera automatiquement. » |
| « TypeError: Failed to fetch » | idem |
| « Enregistré localement (erreur Cloud : Failed to fetch). » | idem |
| « Connexion Internet rétablie. » | inchangé |

Le texte d'origine n'est pas perdu : il part au journal de diagnostic
(`console.warn` + `reportCloudIncident`), jamais à l'écran.

### Verrou 2 — deux échecs identiques ne font qu'un bandeau

`toastDedupeKey()` compare les messages sous une forme normalisée (casse,
accents, espaces, ponctuation finale). Deux échecs qui ne diffèrent que par le
détail technique sont reconnus comme **le même** bandeau : celui déjà affiché est
remplacé, pas empilé.

### Verrou 3 — un échec réseau n'est plus une erreur

`classifySyncFailure()` distingue trois natures :

- **réseau** (`Failed to fetch`, `NetworkError`, `net::ERR_INTERNET…`, délai) :
  la pastille reste « Synchronisation en attente », **aucun bandeau** en
  automatique, phrase calme en manuel ; la tentative repart selon l'attente
  espacée (30 s → 10 min) ;
- **identité** (jeton expiré, `permission denied`) : rejoué après
  rafraîchissement du jeton, signalé calmement si cela persiste ;
- **autre** (contrainte, quota, panne serveur) : signalé calmement.

Et `withNetworkRetry()` **rejoue une fois** un échec réseau après 0,9 s, au lieu
de le transformer en échec définitif. Un refus serveur, lui, n'est pas rejoué à
l'aveugle.

## 5. Rien n'est supprimé

- la file de synchronisation n'est **jamais** vidée par un échec (test dédié qui
  lit la branche d'échec du contexte) ;
- les cours, fiches, notes, séances et progrès restent dans le stockage de
  l'appareil (IndexedDB / stockage local), inchangés ;
- aucune migration destructive, aucun `clear()`, aucun `reset` : la v80.33 ne
  touche qu'à l'**affichage** et à la **politique de reprise**.

## 6. Contrôles

`tests/syncSilencieuxV8033.test.mjs` — 10 tests :

1. la phrase de la capture est remplacée par la phrase calme, qui rassure sur les
   données ;
2. huit variantes techniques sont masquées ; quatre messages utiles passent
   intacts, au caractère près ;
3. deux échecs différents produisent la même clé de bandeau (aucun empilement) ;
4. `classifySyncFailure` : réseau / identité / autre, y compris message vide ;
5. la reprise n'a lieu qu'une fois, et seulement pour un échec réseau ;
6. `withNetworkRetry` : réseau → 2 appels, réseau deux fois → 2 appels, refus
   serveur → 1 appel, succès → 1 appel ;
7. une synchronisation automatique reste muette, une demande reste calme ;
8. la phrase historique n'existe plus comme texte affichable (`src/`, `sw.js`,
   `boot.js` analysés commentaires retirés) ;
9. la branche d'échec ne vide pas `syncQueue` et envoie le détail au diagnostic ;
10. le filtre et l'anti-doublon sont bien branchés dans `notify`.

`npm test` : **489 tests, 483 réussis, 5 ignorés, 0 échec** (les ignorés sont les
contrôles d'APK/signature qui demandent un environnement Android). `npx tsc -b` :
0 erreur. `npm run build` : 101 fichiers précachés. `node scripts/verify-apk.mjs` :
« ✅ APK conforme ».

## 7. Version et APK

- `APP_VERSION` **80.33**, `APP_VERSION_CODE` **141**, `APP_RELEASE_ID` **v80.33** ;
- APK **141 / 80.33** — **3 828 135 octets**,
  SHA-256 `6c2f685248b19fe4ec8dae51eeff487e51559a4a7919204d6a8ae869bb5c1728` ;
- même certificat que la v80.32 : la mise à jour s'installe par-dessus,
  **sans désinstallation** — donc sans perdre les cours, notes et progrès ;
- cache `reussite-offline-secure-v141-1` : l'ancien cache est supprimé dès que le
  nouveau service worker prend la main, et le web se recharge une fois sur la
  nouvelle version.

## 8. Pour l'appareil de la capture

Le message ne peut disparaître que si l'appareil exécute une version qui contient
ces verrous. Deux gestes suffisent, et **aucun ne touche aux données** :

1. **Téléphone** : ouvrir `/install` et installer l'APK 141 — il s'installe
   par-dessus l'ancien, signé avec la même clé ;
2. **Navigateur** : recharger simplement la page (le service worker passe de
   lui-même sur `secure-v141-1`).

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 149 075 cartes, 9 570 annales, 115 examens,
50 langues.
