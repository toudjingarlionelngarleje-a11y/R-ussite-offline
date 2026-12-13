# Connexion : un mot de passe correct n’est plus jamais refusé — v80.7

## Ce qui a été mesuré avant de coder

Le 13 décembre 2026, la base a enregistré **deux authentifications réussies** du
compte propriétaire `toudjingarlionelngarleje@gmail.com` :

```text
19 h 07 min 56 s   toudjingarlionelngarleje@gmail.com   succeeded = true
19 h 08 min 47 s   toudjingarlionelngarleje@gmail.com   succeeded = true
```

La fiche était intacte (10 559 octets, `owner_uid` renseigné, mot de passe
présent). Le serveur **acceptait donc le mot de passe**, pendant que l’écran
affichait un verrouillage. Le refus venait du client — et d’une règle serveur
mal ordonnée.

## Les quatre défauts, et leur correctif

| # | Défaut | Effet | Correctif v80.7 |
| --- | --- | --- | --- |
| 1 | Le compteur local (`lockoutUntil`) était testé **avant** toute vérification | 5 fautes de frappe héritées bloquaient 5 minutes, même avec le bon mot de passe | La vérification passe **toujours** d’abord ; le compteur ne décrit plus qu’un échec constaté |
| 2 | Un serveur muet au bout de 7 s était compté comme un mauvais mot de passe | Sur réseau lent, 5 abandons = verrouillage alors que le serveur disait oui | Délai porté à **20 s** ; une absence de réponse donne `networkIssue`, **aucun échec compté** |
| 3 | `navigator.onLine` servait de preuve de joignabilité | Un PC derrière un VPN, un proxy ou un Wi-Fi captif était « hors ligne » → jamais interrogé | Le serveur est interrogé dès que l’application est configurée et que la coupure simulée n’est pas active |
| 4 | `login_or_provision` renvoyait `rate_limited` **avant** de comparer le mot de passe | 8 échecs en 10 min refusaient un bon mot de passe pendant 10 min | Vérification **d’abord** ; la limite (relevée à 20) ne s’applique qu’aux échecs, et le message dit comment sortir |

### Preuve mesurée en base après correctif

Compte QA jetable, mot de passe bcrypt, **9 échecs récents** (au-delà de
l’ancien seuil de 8) :

```text
login_or_provision('qa-neverrefuse-v807@example.com', 'BonMotDePasse-807')
→ ok: true · uid 0c3c55ec-… · owner_uid rattaché · cloud_state renvoyé
```

Compte QA supprimé ensuite (`auth_attempts`, `auth.identities`, `auth.users`,
profil). Compteurs de la base revenus à `11 profils · 9 identités · 2 archives ·
0 fiche sans mot de passe`.

## Deux protections qui ne bloquent plus sans issue

- **Verrou étiqueté par version** : `lockoutVersion` enregistre la version qui a
  posé le verrou. Un verrou écrit par une version précédente est ignoré — une
  mise à jour rend la main immédiatement.
- **Message honnête** : « 5 échecs enregistrés. Rien n’est bloqué : si tu
  retrouves le bon mot de passe, tu peux réessayer tout de suite — c’est le
  serveur qui tranche. »

## La sortie de secours quand le navigateur sert une vieille version

Symptôme possible sur un ordinateur : l’onglet tourne depuis plusieurs jours et
exécute l’ancien code (donc l’ancien verrou), alors que la version publiée est
correcte. Trois dispositions :

1. **Rechargement automatique** : dès qu’un nouveau service worker prend la
   main, la page se recharge **une fois** (`controllerchange`).
2. **Vérification à chaque ouverture** : `registration.update()`.
3. **Bouton « Forcer la mise à jour »** sur l’écran de connexion : désinscrit le
   service worker, supprime les caches de fichiers, recharge la page. Il ne
   touche **jamais** `localStorage` ni IndexedDB : aucune progression d’élève
   n’est effacée (test automatisé sur ce point).

L’écran affiche désormais la version qui tourne et l’état réel du Cloud :

```text
Version 80.7 · Cloud connecté (<projet>.supabase.co) · Forcer la mise à jour
```

Cela permet de distinguer immédiatement « ancienne version affichée » de
« vrai refus » — il n’y a plus d’ambiguïté possible.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `supabase/migrations/20261122200000_login_verified_first.sql` | vérification avant limite de débit, seuil 20, création de fiche si l’identité existe déjà |
| `src/lib/loginLockout.ts` | verrou étiqueté par version (`lockVersionStale`) |
| `src/context/AppContext.tsx` | plus de refus avant vérification, délai 20 s, `networkIssue`, interrogation serveur malgré `navigator.onLine` |
| `src/lib/forceRefresh.ts` | sortie de secours sans perte de données |
| `src/main.tsx` | rechargement sur `controllerchange` + `registration.update()` |
| `src/screens/AuthScreen.tsx` | version affichée, état Cloud, bouton de mise à jour, bandeau « aucun échec compté » |
| `tests/loginNeRefuseJamaisV807.test.mjs` | 6 tests |

## Contrôles

```text
tsc -b                    0 erreur
npm run build             OK
npm test                  suite complète au vert (dont 6 tests v80.7)
APK                       115 · 80.7 · signature v2+v3 vérifiée
cache                     secure-v115-1
```
