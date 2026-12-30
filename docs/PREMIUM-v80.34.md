# v80.34 — Premium offert qui tient, et alerte à chaque achat

> « Et concernant le mode prenium lorsque je l'offre à quelqu'un le plan doit
> passer de gratuit à prenium. Et si il achète aussi je dois recevoir une
> notification. »

Deux demandes, deux défauts distincts — mesurés dans le code, pas supposés.

## 1. « J'offre Premium et le plan reste gratuit »

### Ce qui se passait

Trois mécanismes se contredisaient :

1. le Propriétaire cliquait « Offrir Premium » → la fonction serveur
   `owner_update_user()` écrivait bien `plan = 'premium'` dans `user_profiles` ;
2. à la synchronisation suivante, **l'appareil de l'élève poussait son profil
   local complet** — `plan = 'gratuit'` compris, car `buildSafeProfileUpsertRow`
   écrivait `plan: normalizedProfile.plan` — et la fiche redevenait gratuite ;
3. la table du Propriétaire affichait **Turso en premier** : Turso est un
   *miroir*, écrit lors d'une copie. Le plan modifié dans Supabase n'y
   apparaissait donc pas, et la ligne continuait d'afficher « Gratuit ».

L'offre était donc perdue deux fois : côté élève (écrasée) et côté affichage
(miroir périmé).

### Ce qui change

**Un seul arbitre : `src/lib/planMerge.ts`** (fonction pure, testée).

| Situation | Qui gagne |
| --- | --- |
| La fiche Cloud a changé après la dernière modification locale du plan | **le Cloud** (offre du Propriétaire, paiement validé, retour au gratuit) |
| L'appareil a activé Premium plus récemment (paiement déclaré hors connexion) | **l'appareil** — une fiche ancienne n'écrase plus un achat |
| Compte Propriétaire | **toujours Premium** par identité |
| Aucune fiche Cloud | l'appareil |

- `buildSafeProfileUpsertRow` n'envoie plus le plan local tel quel : il envoie
  le résultat de `mergePlan`, donc **le Premium offert n'est plus effacé**.
- La synchronisation renvoie `pulledPlan` quand le Cloud a changé ; l'application
  l'adopte (`applyAdoptedPlan`) et l'élève lit une phrase calme :
  « Ton accès Réussite Plus vient d'être activé. Jusqu'au … ».
- Le profil gagne `planChangedAt` (facultatif) : date de la dernière
  modification **locale** du plan, posée à l'activation, à la validation d'un
  paiement et à l'expiration. C'est elle qui permet de distinguer « offre du
  Propriétaire » et « achat local pas encore envoyé ».
- Les colonnes `premium_until`, `premium_plan` et `premium_since` sont enfin
  **lues** dans la fiche Cloud (elles ne l'étaient pas : le client repartait
  toujours de ses propres valeurs).

**Côté console Propriétaire :**

- la fiche **Supabase passe avant** le miroir Turso dans la table des comptes ;
- après un changement, la réponse du serveur remplace l'affichage **et** la liste
  est relue (`refreshOwnerUsers()`) : la ligne ne peut plus rester sur l'ancien
  plan ;
- le message dit exactement ce qui vient d'être fait :
  « ⭐ Premium offert à Amina : son plan passe de gratuit à premium, dans le
  Cloud comme dans l'application. » (et, à l'inverse, « repasse au plan gratuit
  (ses cours et sa progression sont conservés) »).

## 2. « S'il achète, je dois recevoir une notification »

### Ce qui se passait

Les alertes de paiement existaient déjà (`buildOwnerPaymentNotifications` :
demande reçue, paiement validé, refusé), mais elles ne se déclenchaient que si
`state.paymentOrders` contenait la demande. Or les demandes n'étaient relues au
Cloud **qu'au démarrage et au retour du réseau** : un élève qui payait pendant
que le Propriétaire avait l'application ouverte ne produisait aucune alerte.

### Ce qui change

Une veille propriétaire, tant que l'application est ouverte :

- relecture des demandes **toutes les 60 s** ;
- au **retour sur l'onglet** (`focus`) et au retour de visibilité ;
- au retour du réseau (comportement existant, conservé).

Chaque nouvelle demande devient une notification du centre (cloche) **et** un
bandeau, avec le montant, la méthode, le plan et la référence :

> 🔔 **Nouvelle demande Premium : 6 000 FCFA**
> Amina déclare un paiement Airtel Money (plan mensuel), référence TX-778.
> À vérifier puis valider.

Le refus et la validation restent notifiés comme avant. `payment_orders` est déjà
lisible par le Propriétaire (politique `payment_orders_own_select` :
`owner_uid = auth.uid() or public.is_owner()`), et les montants ne sont jamais
inventés : ils viennent de la demande.

## 3. Rien n'est supprimé

- aucune écriture destructive : `mergePlan` **choisit** une valeur, elle n'efface
  rien ;
- les cours, fiches, notes, séances et progrès ne sont pas touchés : seule la
  colonne `plan` (et ses dates) est concernée ;
- un retour au gratuit laisse le compte entièrement lisible ;
- la mise à jour APK garde le même certificat : installation par-dessus, sans
  désinstallation donc sans perte.

## 4. Contrôles

`tests/premiumV8034.test.mjs` — 14 tests :

1. Premium offert → plan `premium`, source `cloud`, adoption signalée ;
2. fiche Cloud inchangée → aucune adoption ;
3. activation locale plus récente → conservée (achat hors connexion) ;
4. retour au gratuit décidé par le Propriétaire → respecté ;
5. compte Propriétaire → Premium quoi qu'annonce la fiche ;
6. sans fiche Cloud → plan local conservé ;
7. date de référence : `updated_at`, `created_at` en secours ;
8. phrases d'annonce (hausse et baisse) sans jargon ;
9. `applyAdoptedPlan` réécrit le plan **et** la date de référence ;
10. le profil poussé au Cloud ne peut plus effacer un Premium offert (et les
    colonnes Premium sont réellement lues) ;
11. la console affiche Supabase avant Turso ;
12. « Offrir Premium » annonce le passage et relit la liste ;
13. un achat produit une notification propriétaire complète ;
14. la veille relit les demandes toutes les 60 s, au focus et au retour de
    visibilité.

`npm test` : **503 tests, 502 réussis, 1 ignoré, 0 échec** (l’ignoré demande un
environnement Android complet ; en CI, les contrôles d’APK sont également ignorés) ; `npx tsc -b` :
0 erreur ; `npm run build` : 101 fichiers précachés ; `node scripts/verify-apk.mjs` :
« ✅ APK conforme ».

## 5. Version et APK

- `APP_VERSION` **80.34**, `APP_VERSION_CODE` **142**, `APP_RELEASE_ID` **v80.34** ;
- APK **142 / 80.34** — **3 828 136 octets**,
  SHA-256 `f14d39cd2a5ff8e6cdecc698f20dbb06a043a33ab7bdf6ccd593dc7d3f0d9817` ;
- même certificat que la v80.33 : la mise à jour s'installe par-dessus ;
- cache `reussite-offline-secure-v142-1`.

## 6. Ce qui reste côté Cloud

Les fonctions serveur utilisées ici (`owner_cloud_users`, `owner_update_user`)
vivent dans `supabase/migrations/20261122240000_owner_cloud_users_v80_12.sql`.
Si la migration n'est pas encore exécutée sur le projet Supabase, la console
retombe sur la mise à jour directe (avec la session du Propriétaire) et dit
précisément pourquoi. Aucune nouvelle migration n'est nécessaire pour la v80.34.
