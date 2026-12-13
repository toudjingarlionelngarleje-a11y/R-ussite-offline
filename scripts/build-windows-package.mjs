#!/usr/bin/env node
/**
 * v79.6 — Fabrique le pack Windows à télécharger.
 *
 *   node scripts/build-windows-package.mjs
 *
 * Sortie : `public/downloads/nova-education-windows.zip` (+ son `.sha256`).
 *
 * Le pack n’est **pas** un exécutable : il contient un raccourci et un lanceur
 * qui ouvrent l’application dans sa propre fenêtre, en mode application, avec
 * Edge ou Chrome. L’installation complète (icône du menu Démarrer, démarrage
 * hors ligne, mises à jour automatiques) se fait par l’invite PWA du navigateur,
 * que le panneau « Windows » de l’application déclenche en un clic.
 *
 * L’archive est **déterministe** : mêmes fichiers ⇒ mêmes octets ⇒ même
 * empreinte SHA-256, donc vérifiable en CI et dans `app-release.json`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'downloads');
const OUT_ZIP = join(OUT_DIR, 'nova-education-windows.zip');
const OUT_SHA = join(OUT_DIR, 'nova-education-windows.zip.sha256');

const SITE = 'https://reussite-offline.vercel.app';
const APP_NAME = 'Nova Éducation';

const README = `${APP_NAME} — version Windows
================================

Ce dossier contient deux façons d'ouvrir l'application sur un PC Windows 10 ou 11.

1. RECOMMANDÉ — installer l'application (une fois, avec Internet)
   Ouvrez ${SITE} dans Edge ou Chrome, puis cliquez sur l'icône
   « Installer » à droite de la barre d'adresse (ou menu ⋮ → Applications →
   Installer ce site en tant qu'application).

   Résultat : icône dans le menu Démarrer, fenêtre dédiée sans barre d'adresse,
   et fonctionnement hors ligne après le premier chargement — les cours déjà
   ouverts restent disponibles sans réseau.

2. RACCOURCI — ouvrir sans installer
   Double-cliquez sur « Nova Éducation.cmd » : l'application s'ouvre dans une
   fenêtre dédiée en mode application (Edge ou Chrome). Si aucun des deux n'est
   présent, votre navigateur par défaut s'ouvre.

   « Nova Éducation.url » fait la même chose, mais dans un onglet classique.

Remarques
---------
• Ce pack ne contient aucun exécutable : seulement un raccourci et un script
  texte, lisibles dans le Bloc-notes. Rien n'est installé sur le PC.
• Windows peut afficher un avertissement au premier lancement d'un fichier .cmd ;
  c'est normal pour un script téléchargé. Vous pouvez vérifier son contenu.
• L'application Android (APK) reste disponible sur ${SITE}/telecharger
• Votre compte est le même partout : les progrès se synchronisent dès que le
  réseau revient.
`;

/** Lanceur : essaie Edge, puis Chrome, puis le navigateur par défaut. */
const LAUNCHER = `@echo off
setlocal
title ${APP_NAME}
set "URL=${SITE}"

rem --- 1. Microsoft Edge en mode application -------------------------------
set "EDGE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "%EDGE%" set "EDGE=%LocalAppData%\\Microsoft\\Edge\\Application\\msedge.exe"

if exist "%EDGE%" (
  start "" "%EDGE%" --app="%URL%" --window-size=1180,820
  goto :eof
)

rem --- 2. Google Chrome en mode application --------------------------------
set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"

if exist "%CHROME%" (
  start "" "%CHROME%" --app="%URL%" --window-size=1180,820
  goto :eof
)

rem --- 3. Navigateur par défaut --------------------------------------------
echo Edge et Chrome sont introuvables : ouverture dans le navigateur par defaut.
start "" "%URL%"
`;

const SHORTCUT = `[InternetShortcut]
URL=${SITE}
IconIndex=0
`;

/* ------------------------------------------------------------------ */
/* Écriture ZIP (méthode « stored » : lisible partout, déterministe)   */
/* ------------------------------------------------------------------ */

function dosDateTime() {
  // 1er janvier 2026, 12:00:00 — horodatage figé pour un résultat reproductible.
  return { time: 0x6000, date: 0x5c61 };
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const { time, date } = dosDateTime();
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data, 'utf8');
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version nécessaire
    local.writeUInt16LE(0x0800, 6); // noms UTF-8
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version d’écriture
    central.writeUInt16LE(20, 6); // version nécessaire
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30); // extra
    central.writeUInt16LE(0, 32); // commentaire
    central.writeUInt16LE(0, 34); // disque
    central.writeUInt16LE(0, 36); // attributs internes
    central.writeUInt32LE(0, 38); // attributs externes
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuffer, end]);
}

const entries = [
  { name: 'Nova Éducation.cmd', data: LAUNCHER },
  { name: 'Nova Éducation.url', data: SHORTCUT },
  { name: 'LISEZ-MOI.txt', data: README },
];

const zip = buildZip(entries);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_ZIP, zip);

const sha256 = createHash('sha256').update(zip).digest('hex');
writeFileSync(OUT_SHA, `${sha256}  nova-education-windows.zip\n`);

console.log(`✅ ${OUT_ZIP.replace(`${ROOT}/`, '')} — ${zip.length} octets`);
console.log(`   SHA-256 ${sha256}`);
console.log(`   ${entries.length} fichiers : ${entries.map((entry) => entry.name).join(' · ')}`);
