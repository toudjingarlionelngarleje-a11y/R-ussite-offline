# Télécharger Nova Éducation sur un PC Windows — v79.6

## Ce qui est livré

Un troisième volet dans la fenêtre « Télécharger l’application », à côté de
« Mobile (PWA) » et « Android ». Il s’ouvre **d’office sur un PC Windows**, et
propose deux chemins complémentaires.

| Chemin | Ce que l’utilisateur obtient | Ce qu’il télécharge | Prérequis |
| --- | --- | --- | --- |
| **Installation PWA** (recommandé) | Icône dans le **menu Démarrer**, fenêtre dédiée sans barre d’adresse, **démarrage hors ligne**, mises à jour automatiques | rien | Edge ou Chrome, avec Internet |
| **Pack de raccourcis** | L’application s’ouvre en **mode fenêtre** sans installation préalable | 3 055 octets (ZIP) | Edge ou Chrome ; repli sur le navigateur par défaut |

Les deux mènent au même compte : e-mail + mot de passe, ou « Continuer avec
Google » une fois le fournisseur activé (voir [`GOOGLE.md`](GOOGLE.md)).

## Ce que contient le pack

`public/downloads/nova-education-windows.zip` — trois fichiers, tous du texte :

| Fichier | Rôle |
| --- | --- |
| `Nova Éducation.cmd` | Lanceur : cherche **Edge** en `--app=https://reussite-offline.vercel.app`, sinon **Chrome**, sinon ouvre le navigateur par défaut. Chemin `--window-size=1180,820`. |
| `Nova Éducation.url` | Raccourci Internet standard (onglet classique). |
| `LISEZ-MOI.txt` | Les deux méthodes, les remarques, l’adresse de `/install`. |

**Aucun exécutable**, aucun installateur, aucune écriture dans le système : le
`.cmd` se lit dans le Bloc-notes. C’est une décision assumée — un `.exe` non
signé serait bloqué par SmartScreen et donnerait un faux air d’installateur.

## Reproductibilité

`scripts/build-windows-package.mjs` fabrique l’archive :

```bash
node scripts/build-windows-package.mjs
# ✅ public/downloads/nova-education-windows.zip — 3055 octets
#    SHA-256 9dc66ab7cbfbd62b293f36ace4c202c68a78c51a8bfbf1d68d3183828700d19d
```

Le ZIP est écrit **sans compression** (méthode `stored`), noms en UTF-8, avec un
**horodatage figé** au 1er janvier 2026 : mêmes entrées ⇒ mêmes octets ⇒ même
empreinte. `tests/windowsPack.test.mjs` relance le script et exige l’égalité.

Empreinte publiée :

```
9dc66ab7cbfbd62b293f36ace4c202c68a78c51a8bfbf1d68d3183828700d19d
```

Elle apparaît à trois endroits, et un test vérifie qu’ils ne divergent pas :
`src/components/WindowsDownloadPanel.tsx`, `public/install.html`, `app-release.json`.

## Garanties vérifiées par les tests

`tests/windowsPack.test.mjs` — 4 tests, plus les détections pures :

1. **archive valide** : signatures ZIP, CRC de chaque entrée, trois fichiers, aucun `.exe/.bat/.ps1/.dll` ;
2. **lanceur correct** : Edge, Chrome, `--app=`, et un repli qui ne laisse jamais une fenêtre vide ;
3. **reproductibilité** : reconstruction ⇒ même SHA-256 ;
4. **empreinte unique** : fichier `.sha256`, manifeste, panneau, page `/install` — et aucune empreinte APK périmée sur `/install` ;
5. **détection** : `isWindows` (un UA Android qui mentionne « Windows » reste mobile) et `defaultInstallTab` (`android → apk`, PC Windows → `windows`, macOS/iOS → `pwa`), avec compatibilité de l’appel à un seul argument.

## Côté service

| Chemin | `Content-Type` | `Content-Disposition` | Cache |
| --- | --- | --- | --- |
| `/downloads/nova-education-windows.zip` | `application/zip` | `attachment; filename="nova-education-windows.zip"` | `max-age=0, must-revalidate` |
| `/downloads/nova-education-windows.zip.sha256` | `text/plain; charset=utf-8` | — | `max-age=0, must-revalidate` |

`scripts/inject-sw-precache.mjs` exclut déjà `public/downloads/` du précache :
le pack n’alourdit ni l’installation de la PWA ni le service worker.

## Limites, dites nettement

- Le pack **ne fonctionne pas hors ligne avant le premier chargement** : c’est le
  service worker qui installe les fichiers, donc il faut du réseau une première
  fois (comme pour l’APK).
- Sans Edge ni Chrome, le lanceur retombe sur le navigateur par défaut : en mode
  onglet, pas en fenêtre dédiée.
- Ce n’est **pas** une application de bureau packagée (Electron) : pas d’exécutable
  autonome, pas d’intégration au système au-delà du raccourci et de la PWA.
- Windows SmartScreen peut demander une confirmation pour un `.cmd` téléchargé ;
  le `LISEZ-MOI.txt` l’explique et le script reste lisible.
