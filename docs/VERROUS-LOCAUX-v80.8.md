# Les verrous locaux ne peuvent plus barrer l’entrée — v80.8

## Pourquoi la v80.7 ne suffisait pas

La v80.7 a corrigé le refus **serveur** : la base ne renvoie plus `rate_limited`
avant de comparer le mot de passe, et l’application ne bloque plus avant
vérification. Le serveur acceptait donc le mot de passe — et l’écran pouvait
**toujours** refuser, parce que deux protections purement locales restaient
sans issue. La base n’en savait rien : rien n’y apparaissait, aucune trace.

### Défaut 1 — un bannissement « définitif » sur une faute de saisie

`registerAdminEscalation` s’exécute dès qu’une saisie contient la séquence
`Admin__`. Il ajoutait l’adresse à `adminBlockedIdentities`, **sans échéance**.
`loginAccount` testait ensuite `isIdentityBanned` **avant** toute vérification :

```
« Identité bannie : la commande « Admin__ » a été utilisée depuis ce compte.
  Seul le Propriétaire peut lever ce blocage. »
```

Le Propriétaire ne pouvait pas lever son propre blocage sans entrer dans
l’application — impasse circulaire. Un copier-coller ou un gestionnaire de mots
de passe suffisait à la déclencher.

### Défaut 2 — l’écran « ACCÈS BLOQUÉ » ne vérifiait qu’en local

`releaseAdminLockdown` comparait le mot de passe **uniquement** à l’empreinte
PBKDF2 de l’appareil, et exigeait un profil Propriétaire **local**. Sur un
navigateur dont l’empreinte est ancienne (ou sans profil local), le déblocage
refusait un mot de passe correct que le serveur, lui, acceptait.

## Correctifs

| Défaut | Correctif v80.8 |
| --- | --- |
| bannissement sans échéance | durée bornée à **24 h** (`ADMIN_BAN_DURATION_MINUTES`), purgée automatiquement à l’échéance, et ignorée dès qu’elle est dépassée — même si la liste n’a pas encore été nettoyée |
| bannissement testé avant tout | message honnête : « ce n’est pas un refus de ton mot de passe », avec le temps restant et **deux issues** (déblocage Propriétaire, réinitialisation locale) |
| déblocage vérifié seulement en local | vérification locale **puis** serveur (`establishCloudSession`) : le Propriétaire peut se débloquer depuis n’importe quel navigateur, avec le mot de passe que la base a enregistré |
| aucune sortie visible | bouton « Réinitialiser la protection locale », sur l’écran de connexion **et** sur l’écran bloqué, avec confirmation |

### Ce que la réinitialisation touche — et ce qu’elle ne touche pas

```ts
setState((prev) => ({
  ...prev,
  activeProfileId: null,
  security: createInitialSecurityState(),   // verrouillage, bannissement, compteurs
}));
```

Seul l’objet `security` est remis à zéro. **Comptes, cours, notes, sessions,
progrès et sauvegardes Cloud restent intacts** — un test automatisé vérifie
qu’aucun tableau de données d’élève n’est vidé.

## Ce que l’élève voit maintenant

Sur l’écran de connexion, si une protection locale est active :

```
Protection locale de cet appareil : une identité est écartée par la garde locale.
Réinitialiser la protection locale (tes comptes, cours et progrès restent intacts).
```

Sur l’écran bloqué :

```
Version 80.8 · échelle de blocage : 5 min → 30 min → 3 h → 24 h
Un faux positif ? Sortie de secours
[ Réinitialiser la protection locale ]   →  [ Confirmer (aucune donnée d’élève effacée) ]
```

Et la ligne de version permet de distinguer immédiatement « ancienne version
affichée » de « refus réel ».

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `src/lib/adminGuard.ts` | `ADMIN_BAN_DURATION_MINUTES`, `adminBanRemainingMs`, `isIdentityBanned(…, now)` ignore une échéance dépassée |
| `src/types/index.ts`, `src/lib/securityFirewall.ts` | champ `adminBanUntil` |
| `src/context/AppContext.tsx` | bannissement daté, purge au démarrage, déblocage vérifié par le serveur, `resetLocalSecurityGuard` |
| `src/screens/AdminLockScreen.tsx` | version affichée, bannissement « 24 h », sortie de secours confirmée |
| `src/screens/AuthScreen.tsx` | liste des protections locales actives + réinitialisation |
| `tests/verrouLocalV808.test.mjs` | 7 tests |

## Contrôles

```text
tsc -b                    0 erreur
npm run build             OK (100 fichiers précachés)
npm test                  238 tests — 238 réussis, 0 échec
APK                       3 787 085 octets · code 116 · 80.8 · v2+v3
SHA-256                   4c74bdc21ccf83f47cd08f5ea5912cdeb3d0f44a2c9484255e79bff4203536ea
cache                     secure-v116-1
```
