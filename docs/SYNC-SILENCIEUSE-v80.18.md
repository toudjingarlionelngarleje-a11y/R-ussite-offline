# Plus de bandeau d'erreur technique pendant la synchronisation — v80.18

## Le défaut, tel qu'il apparaissait

Capture du 12 décembre 2026, écran de réglages de l'application Android :

> **Erreur de synchronisation Supabase :** Erreur réseau Supabase. Tes données
> restent sauvegardées sur cet appareil.
>
> **Erreur de synchronisation Supabase :** Erreur réseau Supabase. Tes données
> restent sauvegardées sur cet appareil.

Deux bandeaux rouges identiques, empilés, par-dessus le bouton « Commencer ».

## Trois fautes dans une seule phrase

1. **Le jargon à l'écran.** Le nom du service (« Supabase ») et l'erreur brute
   (« Erreur réseau Supabase ») n'apprennent rien à l'élève : c'est un détail de
   diagnostic.
2. **La répétition.** L'échec laissait la file de synchronisation pleine ; l'effet
   de reprise relançait un envoi **toutes les 1,5 s** et chaque échec ajoutait un
   bandeau. Deux messages visibles = au moins deux tentatives ratées.
3. **Le ton alarmant.** Rien n'était perdu : les données étaient bien sur
   l'appareil, et l'envoi devait reprendre seul.

## Corrections

### 1. Une synchronisation automatique ne parle plus

`syncNow({ trigger: 'auto' })` (reprise automatique) ne produit **aucun** message,
ni en échec ni en succès. L'état reste visible là où il doit l'être : la pastille
de synchronisation, qui affiche désormais **« Synchronisation en attente »**
(ambre) au lieu de « Erreur de synchronisation » (rouge), avec une info-bulle
« tes données sont enregistrées sur cet appareil, l'envoi reprendra
automatiquement ».

Une synchronisation **demandée** (bouton « Synchroniser maintenant », « Actualiser
Cloud ») répond une phrase calme et sans jargon :

- échec : « Synchronisation impossible pour le moment. Tes données restent
  enregistrées sur cet appareil : un nouvel essai se fera automatiquement. »
- succès : « Synchronisation terminée : tout est à jour. »
- hors connexion : « Sans connexion pour le moment : tes données restent
  enregistrées sur cet appareil, et la synchronisation reprendra dès le retour du
  réseau. »

### 2. La reprise est espacée (fini la boucle)

`src/lib/syncFeedback.ts` fixe les paliers : **30 s → 1 min → 2 min → 5 min →
10 min**, remis à zéro au premier succès. Le délai est calculé depuis le dernier
échec : plus d'envoi toutes les 1,5 s, donc plus de bandeaux en série, et moins de
réseau et de batterie consommés.

### 3. Aucun texte technique ne peut atteindre l'écran

`safeSyncMessage()` filtre les termes de diagnostic — `supabase`,
`failed to fetch`, `typeerror`, `erreur réseau`, `postgrest`, `jwt`, `rls`… — et
les remplace par la phrase calme. Le détail réel n'est pas perdu : il part au
journal de diagnostic (`reportCloudIncident`, étape `sync`), invisible pour
l'élève.

### 4. Deux bandeaux identiques ne peuvent plus s'empiler

`notify()` ignore une phrase identique à la précédente pendant 8 secondes. Le
défaut de la capture est donc impossible même si un autre écran le réclamait.

## Contrôles

- `tests/syncFeedbackV8018.test.mjs` (12 tests) : silence des reprises
  automatiques, phrases sans jargon (aucun terme technique), paliers de reprise
  monotones et plafonnés, refus d'un texte technique, câblage du contexte
  (déclencheur `auto`, anti-doublon), pastille apaisée, bouton manuel intact ;
- suite complète : **322/322**, `tsc -b` 0 erreur, build dans les budgets ;
- APK : `versionCode 126` / `versionName 80.18`.

## Ce qui change pour l'élève

Pendant l'installation ou hors connexion, l'application ne montre plus aucun
bandeau d'erreur : elle enregistre sur l'appareil et reprend l'envoi plus tard.
S'il demande lui-même une synchronisation, il reçoit une phrase simple, une
seule fois.
