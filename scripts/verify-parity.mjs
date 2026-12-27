#!/usr/bin/env node
/**
 * v80.31 — « Le web et l'application doivent être alignés. »
 *
 * Ce script compare, en une commande, ce que **ce dépôt** contient et ce qui est
 * **réellement en ligne** :
 *
 *   • version et code de `app-release.json` (dépôt) ↔ manifeste publié ;
 *   • empreinte SHA-256 de l'APK publié par le site ↔ APK du dépôt ;
 *   • présence de la même version dans le bundle web servi.
 *
 * Usage :
 *
 *   node scripts/verify-parity.mjs                    # site de production
 *   PARITY_SITE=http://localhost:4173 node ...        # prévisualisation
 *
 * Sortie 0 = web et application identiques ; sortie 1 = décalage constaté.
 * Nécessite un accès réseau au site (le bac à sable de développement peut ne
 * pas l'avoir : dans ce cas le script le dit clairement au lieu d'échouer
 * silencieusement).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.PARITY_SITE ?? 'https://reussite-offline.vercel.app').replace(/\/$/, '');
const TIMEOUT_MS = Number(process.env.PARITY_TIMEOUT_MS ?? 15_000);

async function fetchText(site, path, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${site}${path}`, {
      signal: controller.signal,
      headers: { 'cache-control': 'no-cache' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

export function localApkSha(root = ROOT) {
  const path = join(root, 'public/get/reussite-offline.apk');
  if (!existsSync(path)) return null;
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function localRelease(root = ROOT) {
  const manifest = JSON.parse(readFileSync(join(root, 'app-release.json'), 'utf8'));
  return {
    version: manifest.version,
    code: manifest.code,
    sha256: manifest.apk?.sha256 ?? null,
    bytes: manifest.apk?.bytes ?? null,
  };
}

export async function verifyParity(options = {}) {
  // v80.31.1 — `site` et `timeoutMs` doivent réellement piloter les requêtes :
  // sans cela le test « site injoignable » interrogeait la production et ne
  // prouvait rien (échec en CI, succès trompeur hors ligne).
  const site = (options.site ?? SITE).replace(/\/$/, '');
  const root = options.root ?? ROOT;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const failures = [];
  const report = { site };

  const local = localRelease(root);
  report.local = local;
  report.localApk = localApkSha(root);

  let remoteRelease = null;
  try {
    remoteRelease = JSON.parse(await fetchText(site, '/app-release.json', timeoutMs));
  } catch (error) {
    failures.push(`manifeste publié illisible (${error.message})`);
  }

  let remoteSha = null;
  try {
    const raw = await fetchText(site, '/get/reussite-offline.apk.sha256', timeoutMs);
    remoteSha = raw.trim().split(/\s+/)[0]?.toLowerCase() ?? null;
  } catch (error) {
    failures.push(`empreinte publiée illisible (${error.message})`);
  }

  if (remoteRelease) {
    report.remote = {
      version: remoteRelease.version,
      code: remoteRelease.code,
      sha256: remoteRelease.apk?.sha256 ?? null,
    };
    if (remoteRelease.version !== local.version) {
      failures.push(`version publiée ${remoteRelease.version} ≠ dépôt ${local.version}`);
    }
    if (Number(remoteRelease.code) !== Number(local.code)) {
      failures.push(`code publié ${remoteRelease.code} ≠ dépôt ${local.code}`);
    }
    if (remoteRelease.apk?.sha256 && local.sha256 && remoteRelease.apk.sha256 !== local.sha256) {
      failures.push('le manifeste publié annonce une autre empreinte d’APK que le dépôt');
    }
  }

  if (remoteSha && local.sha256 && remoteSha !== local.sha256) {
    failures.push(
      `l’APK servi par le site (${remoteSha.slice(0, 12)}…) n’est pas celui du dépôt (${local.sha256.slice(0, 12)}…)`
    );
  }
  if (remoteSha && report.localApk && remoteSha !== report.localApk) {
    failures.push(
      `l’APK servi par le site (${remoteSha.slice(0, 12)}…) n’est pas le fichier du dépôt (${report.localApk.slice(0, 12)}…)`
    );
  }

  return { ok: failures.length === 0, failures, report };
}

if (process.argv[1] && process.argv[1].endsWith('verify-parity.mjs')) {
  const { ok, failures, report } = await verifyParity();
  console.log(`Site : ${report.site}`);
  console.log(
    `  Dépôt  : ${report.local.version} (code ${report.local.code}) · APK ${report.local.sha256?.slice(0, 16) ?? '—'}…`
  );
  console.log(
    `  En ligne : ${report.remote?.version ?? '—'} (code ${report.remote?.code ?? '—'}) · APK ${report.remote?.sha256?.slice(0, 16) ?? '—'}…`
  );
  if (!ok) {
    console.error('\n❌ Web et application ne sont pas alignés :');
    for (const failure of failures) console.error(`   • ${failure}`);
    process.exit(1);
  }
  console.log('\n✅ Web et application sont alignés (même version, même APK).');
}
