# Le message de mise à jour ne raconte plus la version — v80.19

## La demande

> « À chaque nouvelle version n'affiche pas les nouvelles fonctionnalités ou les
> données qui ont été ajoutées lorsque tu envoies le message de mise à jour. »

## Ce que montrait le dialogue

Capture du 12 décembre 2026, application Android, fenêtre « Mettre à jour » :

- le paragraphe coupé en haut — « … twoFactorEnabled). Six tests échouent si un
  secret réapparaît. » ;
- « Les contenus hors ligne sont enfin honorées (v78.1) — les cours, fiches et
  annales sont déjà embarqués dans l'application : *Préparer hors ligne* ne
  simule plus une fausse barre de progression… » ;
- « Consentement explicite pour l'IA (v78.1) — l'assistance IA n'est plus activée
  par défaut… » ;
- « Base de données : sélection déterministe à la connexion (v78.1) — l'audit a
  montré que la fonction serveur *login_or_provision* choisissait la ligne de
  profil sans tri explicite… » ;
- la liste des compteurs ajoutés (« 250 000 chapitres », « +100 000 », etc.).

Autrement dit : un journal technique de plusieurs paragraphes, alors que la
fenêtre ne sert qu'à installer une mise à jour.

## Ce que le dialogue dit maintenant

```
Mise à jour de l'application — v80.19
    v80.18 → v80.19 · 2026-11-22

[ L'application télécharge le nouvel APK (3,8 Mo), Android propose
  « Mettre à jour », et tes comptes, ta progression et tes réglages
  sont conservés : même application, même signature. ]

[        Mettre à jour maintenant        ]
[  Plus tard  ] [  Ne plus proposer  ]
```

Rien d'autre. Le bandeau d'accueil est aligné :

> **Mise à jour disponible — v80.19**
> Une nouvelle version est disponible : tes comptes et ta progression sont
> conservés.

## Détail des retraits

| Élément | Avant | Après |
| --- | --- | --- |
| Notes de version (`highlights`) | 5 paragraphes dans le dialogue | **retirées** du dialogue (elles restent publiées dans `app-release.json`, pour le site) |
| Compteurs ajoutés (`state.changes`) | liste « 250 000 chapitres +100 000 » | **retirée** |
| Résumé des ajouts (`state.summary`) | bandeau « … : le catalogue a été enrichi » | **retiré** |
| Carte « Version des données » | « Nouveautés : … » | **retiré** (les deux versions restent lisibles) |
| Libellé d'état | « Nouvelles données disponibles » | « Mise à jour disponible » |
| Taille de l'APK | 3,6 Mo (Mio arrondis) | **3,8 Mo** (Mo décimaux, comme `/install`) |

La promesse qui compte — « tes comptes, ta progression et tes réglages sont
conservés : même application, même signature » — reste en évidence.

## Contrôles

- `tests/appUpdateSobreV8019.test.mjs` (7 tests) : absence de `highlights`, de
  `changes`, de `summary` et de « Nouveautés : » dans le message ; présence des
  seuls éléments utiles (version, taille, conservation, boutons) ; libellés
  sobres ; `formatMegaBytes(3 807 565) === '3,8 Mo'` ; notes toujours publiées
  dans le manifeste ;
- suite complète : **329/329**, `tsc -b` 0 erreur, build dans les budgets ;
- APK : `versionCode 127` / `versionName 80.19`, et vérification dans l'archive
  embarquée : plus aucun rendu `app-update-changes` ni `data-version-summary`.
