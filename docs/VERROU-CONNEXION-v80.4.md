# Un mot de passe correct n’est plus refusé par le verrou local — v80.4

## Le défaut

`loginAccount` commençait par ceci, **avant** toute vérification :

```ts
if (secCfg.bruteForceProtection && sec.lockoutUntil) {
  const remainingMs = new Date(sec.lockoutUntil).getTime() - Date.now();
  if (remainingMs > 0) return { ok: false, error: 'Verrouillage anti-bruteforce actif…' };
}
```

Conséquence : cinq fautes de frappe (un mot de passe tapé sur un clavier de
téléphone, c’est vite fait) bloquaient **cinq minutes** l’élève — y compris
lorsqu’il saisissait ensuite le **bon** mot de passe, et y compris lorsque le
serveur l’aurait accepté. C’est exactement l’écran rapporté :

> « 5 échecs détectés : compte temporairement verrouillé pendant 5 minutes. »

Une protection locale qui refuse une identité valide n’est pas une protection :
c’est une impasse.

## La règle retenue

| Situation | Décision |
| --- | --- |
| Cloud joignable | **la tentative passe** ; le serveur tranche (il limite lui-même le débit) |
| Hors connexion | le verrou local s’applique ; le message donne le temps restant |
| Verrou expiré / protection désactivée / date illisible | rien ne bloque |

Cette décision vit dans **`src/lib/loginLockout.ts`** (`evaluateLockout`), donc
elle est testable sans React ni navigateur.

## Deux défauts voisins corrigés

1. **Le verrou s’effaçait par accident** : un échec pendant un verrou actif
   écrivait `lockoutUntil: null` (le compteur n’ayant pas atteint 5), ce qui
   **levait** la protection. `nextLockoutUntil` conserve désormais la date.
2. **Le message mentait** : en ligne, il annonçait « verrouillé 5 minutes »
   alors que rien n’était verrouillé. Il dit maintenant l’un ou l’autre :
   - en ligne : « 5 échecs. Le serveur reste seul juge : si tu retrouves le bon
     mot de passe, tu peux réessayer tout de suite. »
   - hors connexion : « la vérification locale est suspendue 5 minutes.
     Reconnecte-toi à Internet pour que le serveur vérifie ton mot de passe
     immédiatement. »

## Preuves

`tests/loginLockout.test.mjs` — 6 tests : verrou actif + Cloud joignable (passe),
verrou actif + hors connexion (refus chiffré et actionnable), verrou expiré /
protection désactivée / date illisible (rien ne bloque), échec pendant verrou
(la date est conservée), et vérification du branchement dans `AppContext`
(`evaluateLockout`, `cloudUsable: cloudAccess.usable`, `nextLockoutUntil`,
absence de refus avant vérification).

Total : **214 tests applicatifs**, 52 tests Elixir, `tsc -b` sans erreur,
`npm run apk:verify` conforme.

## APK 112

- `versionCode 112` · `versionName 80.4` · API 24 → 34 · signature v2 + v3
- 3 782 989 octets · SHA-256 `f51732f6d1753f7e3945323f057a0db9339aabd720f32ff61a83a23df871f715`
- même clé : installation par-dessus la version précédente
