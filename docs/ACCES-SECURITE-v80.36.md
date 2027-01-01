# v80.36 — « Pare-feu & Antivirus » : compte Propriétaire uniquement

> Demande : « La section : Antivirus et Pare-feu ne doit être visible que dans le
> compte propriétaire. »

## Ce qui change

| Où la section apparaissait | v80.35 | v80.36 |
| --- | --- | --- |
| Entrée de menu « Centre de sécurité » (groupe *Réservé au personnel*) | admin + Propriétaire | **Propriétaire seul** |
| Bouton « Bouclier N feux » du bandeau (écrans ≥ `xl`) | admin + Propriétaire | **Propriétaire seul** |
| Encart de l'écran « Confidentialité & Accès » | tous (bouton *Ouvrir le Bouclier*) | **Propriétaire seul** |
| Écran `security` lui-même | admin + Propriétaire | **Propriétaire seul** |

Rien d'autre ne bouge : la carte de refus `StaffGate` reste en place, et les
réglages de confidentialité (export des données, chiffrement local, consentement
lecture IA, accessibilité) restent ouverts à **tous** les comptes.

## La règle, en un seul endroit

`src/lib/accessRoles.ts` :

```ts
const ADMIN_ACCESS = { teacherSpace: true,  adminSpace: true,  securityCenter: false };
const OWNER_ACCESS = { teacherSpace: true,  adminSpace: true,  securityCenter: true  };
```

| Rôle | Espace enseignant | Admin & Qualité | **Pare-feu & Antivirus** | Console Propriétaire |
| --- | :---: | :---: | :---: | :---: |
| `user` (élève, défaut) | ✗ | ✗ | ✗ | ✗ |
| `teacher` | ✓ | ✗ | ✗ | ✗ |
| `admin` | ✓ | ✓ | **✗** | ✗ |
| `owner` | ✓ | ✓ | **✓** | ✓ |

Le Propriétaire reste reconnu **par son identité** (`isOwnerProfile`) autant que
par son rôle : une fiche locale qui dirait `user` sur l'appareil du Propriétaire
ne lui ferme pas sa console, et un rôle `owner` ne peut **jamais** arriver par
une fiche Cloud (il serait forgeable).

## Ce qui **n'est pas** retiré

La protection continue pour tout le monde, exactement comme avant :

- les **100 pare-feux WAF** et les **8 systèmes antivirus** restent armés dans
  `src/lib/securityFirewall.ts` ;
- le blocage DOM, la garde anti-escalade « Admin\_\_ », le contrôle d'intégrité et
  les alertes de sécurité continuent de tourner dans `AppContext` ;
- aucune donnée n'est touchée, aucun journal n'est effacé.

C'est la **console** (scan manuel, test EICAR, journal SIEM, réglages des
boucliers) qui est réservée — pas la protection.

## Vérifications

- `tests/securiteProprietaireV8036.test.mjs` — **8 tests** : capacité réservée au
  Propriétaire (rôle et identité), refus pour `admin`/`teacher`/`user` via
  `canOpenScreen('security', …)`, menu et bandeau pilotés par la capacité, encart
  de « Confidentialité & Accès » conditionné, protection indépendante du rôle,
  absence de toute action destructive.
- `tests/accesEspacesV8035.test.mjs` mis à jour : l'administrateur n'ouvre plus
  la sécurité.
- `npx tsc -b` : 0 erreur · `npm test` : **538 tests, 0 échec** ·
  `npm run build` : OK · `npm run audit:contenu` : ✅.

## Livraison

APK `versionCode 144` / `versionName 80.36` — **3 836 324 octets**, SHA-256
`5b576d3334608276dcef7332fe04fcd6e3c91c1fc7b51570cbd5f54fbe799f54`, cache
`secure-v144-1`, **même certificat** que la v80.35 (certificat
`1d680018df38…78ad0`) : installation par-dessus, sans désinstallation et sans
perte de progression.
