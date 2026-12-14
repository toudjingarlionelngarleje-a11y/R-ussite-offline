# v80.10 — Formater le Cloud sans perdre un seul compte

> Demande : « Si le Cloud de l’application a un problème, **formate le et réinsère
> les anciens comptes déjà créés dessus**. »

## Ce que « formater » veut dire ici

Deux lectures étaient possibles. Une seule a été retenue, parce que l’autre
détruirait des données d’élève :

| Lecture écartée | Lecture retenue |
|---|---|
| Vider les tables Cloud puis reconstruire | Prendre une **photographie** de chaque fiche, puis remettre d’aplomb l’état **dérivé** du Cloud, sans rien supprimer |
| Repartir de zéro, l’élève se réinscrit | **Réinsérer** les comptes existants : identités sans fiche, fiches sans identité, rattachements et empreintes manquants, états vides restaurés |

Concrètement, le formatage corrige exactement les défauts suivants :

1. **identités `auth.users` sans fiche** `user_profiles` → la fiche est créée ;
2. **fiches sans `owner_uid`** alors qu’une identité existe pour la même adresse → rattachement rétabli ;
3. **fiches sans `password_hash`** alors que l’identité en possède un → empreinte recopiée (jamais lisible par un client) ;
4. **états `{}` vides** alors qu’une photographie contient un état réel → état restauré ;
5. **propriétaire multiple** → un seul rôle `owner`, celui du compte officiel ;
6. **couverture** → `ensure_cloud_account_coverage()` réappliquée (fiches manquantes créées, adresses impossibles archivées sans secret).

## Preuves d’absence de perte

- La migration `supabase/migrations/20261122220000_cloud_format_reinsert.sql` ne
  contient **aucun `delete`**, **aucun `truncate`**, **aucun `drop table`**.
  C’est vérifié par un test (`tests/cloudFormatV8010.test.mjs`), pas seulement
  promis.
- L’ordre des instructions est verrouillé : `insert into public.account_backups`
  précède la **première** écriture dans `user_profiles` (création ou mise à
  jour). Un test échoue si cet ordre change.
- Les archivés (`account_archives`) ne sont jamais touchés.
- L’opération est **rejouable** et **idempotente** : un second passage sur un
  Cloud déjà cohérent n’écrit rien de destructeur et le dit.

## Résultat mesuré sur la base réelle (projet `bfccjtyaoiubvlpflyee`)

| Compteur | Valeur |
|---|---|
| Profils avant / après | **11 / 11** |
| Identités `auth.users` | 9 |
| Fiches photographiées (`format-v80.10`) | **11** |
| Fiches créées depuis une identité sans fiche | 0 |
| Rattachements `owner_uid` rétablis | 0 (aucun ne manquait) |
| Empreintes de mot de passe reprises | 0 (aucune ne manquait) |
| États vides restaurés | 0 (aucun état vide restant) |
| Fiches sans mot de passe | **0** |
| Fiches sans identité Cloud | 2 — conservées, jamais supprimées |
| Identités sans fiche | **0** |
| Archives | 2 — intactes |

Journal : table `public.cloud_repair_runs` (RLS active, `anon`/`authenticated`
révoqués) — chaque exécution y laisse son rapport JSON complet, horodaté.

Restaurer l’état d’une fiche à partir de sa photographie :

```sql
update public.user_profiles p
   set cloud_state_json = b.snapshot -> 'cloud_state_json'
  from public.account_backups b
 where b.profile_id = p.id
   and b.reason = 'format-v80.10'
   and b.captured_at = (select max(captured_at) from public.account_backups
                         where profile_id = p.id and reason = 'format-v80.10')
   and p.id = '<identifiant de la fiche>';
```

## L’erreur `22P02` de la première exécution — cause isolée

Les deux premiers essais (blocs `do $$ … $$` anonymes) ont échoué sur
`22P02: invalid input syntax for type js…`. La cause n’était ni le test JSONB ni
`set_config` : c’était l’affectation

```sql
v_coverage jsonb;
v_coverage := public.ensure_cloud_account_coverage();
```

`ensure_cloud_account_coverage()` renvoie un `TABLE(profils_crees integer,
archives_creees integer)` — c’est-à-dire un **composite**, rendu `(0,2)`, qu’un
`jsonb` ne sait pas convertir. Correction : les deux entiers sont capturés
séparément.

```sql
select profils_crees, archives_creees
  into v_cov_profiles, v_cov_archives
  from public.ensure_cloud_account_coverage();
```

Un test interdit le retour de l’affectation fautive.

## Côté application

- `src/lib/cloudFormat.ts` — fonctions **pures** : lecture tolérante du rapport
  (un champ absent vaut 0, jamais `NaN`), résumé factuel, messages d’erreur.
- `src/lib/cloudFormatRun.ts` — appel de la RPC, délai maximal de 45 s, codes
  traduits (`owner_only`, `timeout`, `network`, `not_installed`, `session`), et
  remontée d’incident via `report_cloud_incident` (étape `format`).
- `src/screens/StorageSyncScreen.tsx` — carte « Formater le Cloud et réinsérer
  les anciens comptes », **visible du seul Propriétaire** (`isOwnerProfile`),
  en **deux temps** : demander, puis confirmer. Aucun texte ne promet une
  suppression ; le rapport affiché provient uniquement des compteurs renvoyés
  par le serveur.

## Contrôles

- `npx tsc -b` : 0 erreur.
- `npm test` : suite complète au vert, dont **9 tests** dédiés
  (`tests/cloudFormatV8010.test.mjs`).
- `npm run apk:verify` : APK **versionCode 118 / versionName 80.10**, signature
  v2 + v3.
- APK : **3 791 182 octets**, SHA-256
  `87c7adf94994057b3e369ed45dcea12ecb23da3bf66e69d9bee98e263391061c`, cache
  `secure-v118-1`.

## Liens

- Page d’installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-118.apk>
- Empreinte : <https://reussite-offline.vercel.app/get/reussite-offline.apk.sha256>
- Manifeste : <https://reussite-offline.vercel.app/app-release.json>
