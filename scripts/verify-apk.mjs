#!/usr/bin/env node
/**
 * v80.1 — Contrôle de l’APK avant publication.
 *
 *   node scripts/verify-apk.mjs [chemin.apk]
 *
 * Défaut d’origine, mesuré le 13 décembre 2026 : tous les APK depuis la v77.1
 * s’annonçaient `versionCode 87 / versionName 77.1` (valeurs figées dans
 * `AndroidManifest.xml`), alors que les fichiers livrés s’appelaient
 * `reussite-offline-108.apk` et que le site annonçait « code 108 ». Android ne
 * pouvait donc pas distinguer les versions.
 *
 * Ce script refuse un APK qui :
 *   • ne s’annonce pas avec la version du manifeste de publication ;
 *   • n’embarque pas la même version web que `src/lib/appVersion.ts` ;
 *   • n’a pas son `app-release.json` (écran « nouvelles données disponibles ») ;
 *   • référence dans `index.html` des fichiers absents de l’archive.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { checkCloudEnv, readCloudEnv } from './check-cloud-env.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APK = process.argv[2] ?? join(ROOT, 'public/get/reussite-offline.apk');
const AAPT2 = join(ROOT, '.cache/android-tools/aapt2');

/* ————— lecture ZIP minimale (les entrées sont stockées ou deflate) ————— */

export function readZipEntries(buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('archive ZIP illisible');
  const count = buffer.readUInt16LE(eocd + 10);
  let pointer = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();

  for (let index = 0; index < count; index += 1) {
    if (buffer.readUInt32LE(pointer) !== 0x02014b50) throw new Error('entrée ZIP invalide');
    const method = buffer.readUInt16LE(pointer + 10);
    const compressedSize = buffer.readUInt32LE(pointer + 20);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(start, start + compressedSize);

    entries.set(name, () => (method === 0 ? raw : inflateRawSync(raw)));
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/* ————— sources de vérité ————— */

const appVersionSource = readFileSync(join(ROOT, 'src/lib/appVersion.ts'), 'utf8');
const expectedVersion = appVersionSource.match(/APP_VERSION = '([^']+)'/)?.[1];
const expectedCode = Number(appVersionSource.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
const manifestRelease = JSON.parse(readFileSync(join(ROOT, 'app-release.json'), 'utf8'));

/** Java : variable d’environnement, sinon JDK embarqué du poste de build, sinon PATH. */
export function resolveJava() {
  const candidates = [
    process.env.JAVA,
    join(ROOT, '.cache/android-tools/java/bin/java'),
    '/home/user/.local/lib/python3.11/site-packages/jdk4py/java-runtime/bin/java',
    'java',
  ].filter(Boolean);
  return candidates.find((candidate) => candidate === 'java' || existsSync(candidate)) ?? 'java';
}

const buildScript = readFileSync(join(ROOT, 'scripts/build-android-apk.sh'), 'utf8');
const scriptCode = Number(buildScript.match(/^VERSION_CODE=(\d+)$/m)?.[1]);
const scriptName = buildScript.match(/^VERSION_NAME="([^"]+)"$/m)?.[1];

/* ————— contrôles ————— */

export function verifyApk(options = {}) {
  const apkPath = options.apkPath ?? APK;
  const failures = [];
  const report = {};

  if (!existsSync(apkPath)) {
    return { ok: false, failures: [`APK introuvable : ${apkPath}`], report };
  }

  const buffer = readFileSync(apkPath);
  report.bytes = buffer.byteLength;
  report.sha256 = createHash('sha256').update(buffer).digest('hex');
  report.mtime = statSync(apkPath).mtime.toISOString();

  // 1. version déclarée à Android
  if (existsSync(AAPT2)) {
    try {
      const badging = execFileSync(options.aapt2 ?? AAPT2, ['dump', 'badging', apkPath], {
        encoding: 'utf8',
      });
      report.versionCode = Number(badging.match(/versionCode='(\d+)'/)?.[1]);
      report.versionName = badging.match(/versionName='([^']+)'/)?.[1];
      report.minSdk = badging.match(/minSdkVersion:'(\d+)'/)?.[1];
      report.targetSdk = badging.match(/targetSdkVersion:'(\d+)'/)?.[1];
    } catch (error) {
      failures.push(`aapt2 n’a pas pu lire l’APK : ${error.message}`);
    }
  } else {
    failures.push('aapt2 introuvable : version Android non vérifiable');
  }

  if (report.versionCode !== expectedCode) {
    failures.push(
      `versionCode de l’APK ${report.versionCode ?? '?'} ≠ ${expectedCode} (src/lib/appVersion.ts)`
    );
  }
  if (report.versionName !== expectedVersion) {
    failures.push(
      `versionName de l’APK ${report.versionName ?? '?'} ≠ ${expectedVersion} (src/lib/appVersion.ts)`
    );
  }
  if (scriptCode !== expectedCode || scriptName !== expectedVersion) {
    failures.push(
      `scripts/build-android-apk.sh annonce ${scriptName ?? '?'} / ${scriptCode ?? '?'}, attendu ${expectedVersion} / ${expectedCode}`
    );
  }

  const entries = readZipEntries(buffer);
  report.webFiles = [...entries.keys()].filter((name) => name.startsWith('assets/www/')).length;
  report.publishedRelease = `${manifestRelease.releaseId} / code ${manifestRelease.code}`;
  if (manifestRelease.code !== expectedCode || manifestRelease.version !== expectedVersion) {
    failures.push(
      `app-release.json annonce ${manifestRelease.version}/${manifestRelease.code}, attendu ${expectedVersion}/${expectedCode}`
    );
  }

  // 2. manifeste de version : volontairement **absent** de l’APK. Servi par le
  // serveur local, il serait comparé à lui-même et aucune mise à jour ne serait
  // jamais proposée. L’application s’appuie sur la version compilée et sur le
  // manifeste publié (repli réseau).
  if (entries.has('assets/www/app-release.json')) {
    failures.push(
      'assets/www/app-release.json ne doit pas être embarqué (il masquerait les mises à jour)'
    );
  }

  // 3. les fichiers référencés par index.html existent
  const indexReader = entries.get('assets/www/index.html');
  if (!indexReader) {
    failures.push('assets/www/index.html absent');
  } else {
    const html = indexReader().toString('utf8');
    const references = [...html.matchAll(/(?:src|href)="\.?\/?([^"#?]+\.(?:js|css|png|webmanifest|svg))"/g)]
      .map((match) => match[1]);
    const missing = references.filter((ref) => !entries.has(`assets/www/${ref}`));
    report.referenced = references.length;
    if (missing.length > 0) failures.push(`fichiers référencés absents : ${missing.join(', ')}`);
  }

  // 3 bis. la version compilée dans le bundle correspond à la version Android
  const jsBlobs = [...entries.entries()]
    .filter(([name]) => name.endsWith('.js'))
    .map(([, reader]) => reader().toString('utf8'));
  const expectedId = `v${expectedVersion}`;
  if (!jsBlobs.some((code) => code.includes(expectedId))) {
    failures.push(`le bundle embarqué ne contient pas la version ${expectedId}`);
  }

  // 3 ter. v80.30 — l’APK doit embarquer les identifiants Cloud.
  // Défaut mesuré : les APK v80.24 → v80.29, construits sans `.env` local,
  // affichaient « Cloud non configuré sur cette installation — la session ne
  // peut pas s’ouvrir ici », et aucun compte ne pouvait être enregistré.
  const cloudEnv = readCloudEnv(ROOT);
  const cloud = checkCloudEnv(cloudEnv);
  report.cloudUrl = cloud.url || null;
  if (!cloud.ok) {
    failures.push(...cloud.problems.map((problem) => `identifiants Cloud : ${problem}`));
    report.cloudEmbedded = false;
  } else {
    const host = cloud.url.replace(/^https:\/\//, '');
    const anonKey = (cloudEnv.VITE_SUPABASE_ANON_KEY ?? '').trim();
    const hasUrl = jsBlobs.some((code) => code.includes(host));
    const hasKey = anonKey.length > 0 && jsBlobs.some((code) => code.includes(anonKey));
    report.cloudEmbedded = hasUrl && hasKey;
    if (!hasUrl) {
      failures.push(
        `l’APK n’embarque pas l’adresse du projet Cloud (${host}) : il afficherait « Cloud non configuré »`
      );
    }
    if (!hasKey) {
      failures.push(
        'l’APK n’embarque pas la clé anon Cloud : il afficherait « Cloud non configuré »'
      );
    }
  }

  // 4. ce qui doit rester dehors (décision v50 : ni l’APK ni le SW dans l’APK)
  for (const forbidden of ['assets/www/get/reussite-offline.apk', 'assets/www/sw.js']) {
    if (entries.has(forbidden)) failures.push(`${forbidden} ne doit pas être embarqué`);
  }

  // 5. signature v2 + v3
  report.signature = null;
  const signer = join(ROOT, '.cache/android-tools/apksigner.jar');
  const java = options.java ?? resolveJava();
  if (existsSync(signer)) {
    try {
      const output = execFileSync(java, ['-jar', signer, 'verify', '--verbose', apkPath], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      report.signature = /Verified using v2 scheme[^:]*: true/.test(output)
        ? /Verified using v3 scheme[^:]*: true/.test(output)
          ? 'v2 + v3'
          : 'v2'
        : /Verified using v1 scheme[^:]*: true/.test(output)
          ? 'v1'
          : 'aucune';
      if (!/Verified using v2 scheme[^:]*: true/.test(output)) {
        failures.push('signature v2 absente');
      }
    } catch (error) {
      failures.push(`signature non vérifiable : ${error.message.split('\n')[0]}`);
    }
  } else {
    failures.push('apksigner introuvable : signature non vérifiée');
  }

  return { ok: failures.length === 0, failures, report };
}

if (process.argv[1] && process.argv[1].endsWith('verify-apk.mjs')) {
  const { ok, failures, report } = verifyApk();
  console.log(`APK : ${APK}`);
  console.log(`  ${report.bytes} octets · SHA-256 ${report.sha256}`);
  console.log(`  Android : versionCode ${report.versionCode} · versionName ${report.versionName} · SDK ${report.minSdk}→${report.targetSdk}`);
  console.log(`  Web embarqué : ${report.webFiles} fichiers · manifeste non embarqué (voulu)`);
  console.log(
    `  Cloud : ${report.cloudEmbedded ? 'identifiants embarqués' : 'ABSENTS'}${report.cloudUrl ? ` · ${report.cloudUrl}` : ''}`
  );
  console.log(`  Signature : ${report.signature}`);
  if (!ok) {
    console.error('\n❌ APK refusé :');
    for (const failure of failures) console.error(`   • ${failure}`);
    process.exit(1);
  }
  console.log('\n✅ APK conforme.');
}
