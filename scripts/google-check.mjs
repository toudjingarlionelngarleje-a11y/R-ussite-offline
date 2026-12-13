#!/usr/bin/env node
/**
 * v79.3 — Contrôle en une commande : la connexion Google est-elle active ?
 *
 *   npm run google:check
 *
 * Aucun secret n’est nécessaire : on interroge les deux points publics du
 * projet Supabase, exactement comme le fait l’application.
 *
 *   1. `GET /auth/v1/settings`        → `external.google` (le fournisseur est-il activé ?)
 *   2. `GET /auth/v1/authorize?...`   → 302 vers accounts.google.com (prêt) ou
 *                                       400 « provider is not enabled » (pas encore)
 *
 * Sortie : code 0 si Google est prêt, 1 sinon — utilisable dans un script.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function env() {
  // Variables d’environnement d’abord (CI), fichier `.env` ensuite (poste local).
  const fromShell = {
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY,
  };
  if (fromShell.VITE_SUPABASE_URL && fromShell.VITE_SUPABASE_ANON_KEY) return fromShell;
  const raw = readFileSync(join(ROOT, '.env'), 'utf8');
  const out = {};
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const at = trimmed.indexOf('=');
    if (at > 0) out[trimmed.slice(0, at)] = trimmed.slice(at + 1);
  }
  return { ...out, ...Object.fromEntries(Object.entries(fromShell).filter(([, v]) => Boolean(v))) };
}

const { VITE_SUPABASE_URL: base, VITE_SUPABASE_ANON_KEY: anonKey } = env();
if (!base || !anonKey) {
  console.error(
    '✖ Configuration absente : renseigne VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (variables d’environnement ou .env).'
  );
  process.exit(1);
}

const origin = 'https://reussite-offline.vercel.app';
const callback = 'https://reussite-offline.vercel.app/?auth=google';
const headers = { apikey: anonKey, origin };

async function settings() {
  try {
    const res = await fetch(`${base}/auth/v1/settings`, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, detail: `HTTP ${res.status}` };
    const payload = await res.json();
    return { ok: true, google: payload?.external?.google === true, email: payload?.external?.email === true };
  } catch (error) {
    return { ok: false, detail: error?.cause?.code ?? error?.name ?? 'réseau' };
  }
}

async function authorize() {
  const url = `${base}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(callback)}`;
  let res;
  try {
    res = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(8000) });
  } catch (error) {
    return { ready: false, status: 0, body: `réseau : ${error?.cause?.code ?? error?.name ?? 'inconnu'}` };
  }
  const location = res.headers.get('location') ?? '';
  if (res.status >= 300 && res.status < 400) {
    return { ready: location.includes('accounts.google.com'), status: res.status, location };
  }
  let body = '';
  try {
    body = (await res.text()).slice(0, 200);
  } catch {
    /* corps illisible */
  }
  return { ready: false, status: res.status, body };
}

console.log(`Projet : ${base}`);
const s = await settings();
if (!s.ok) {
  console.log(`✖ /auth/v1/settings injoignable (${s.detail}). Vérifie le réseau puis réessaie.`);
  process.exit(1);
}
console.log(`   e-mail/mot de passe : ${s.email ? 'activé' : 'désactivé'}`);
console.log(`   Google              : ${s.google ? 'activé' : 'désactivé'}`);

const a = await authorize();
if (a.status === 0) {
  console.log(`✖ /authorize injoignable (${a.body}). Vérifie le réseau puis réessaie.`);
  process.exit(1);
}
console.log(`   /authorize          : HTTP ${a.status}${a.ready ? ' → redirection vers accounts.google.com' : ''}`);

if (s.google && a.ready) {
  console.log('\n✅ Connexion Google prête : « Continuer avec Google » doit fonctionner.');
  process.exit(0);
}

console.log('\n✖ Connexion Google pas encore active.');
if (a.body && /provider is not enabled|unsupported provider/i.test(a.body)) {
  console.log('   Le serveur répond littéralement : « provider is not enabled ».');
}
console.log('\nÀ faire une seule fois (5 minutes) :');
console.log('  1. Google Cloud Console → APIs & Services → OAuth consent screen (External)');
console.log('     puis Credentials → Create credentials → OAuth client ID → Web application.');
console.log(`     Authorized redirect URI : ${base}/auth/v1/callback`);
console.log('  2. Supabase → Authentication → Providers → Google : coller l’identifiant client');
console.log('     et le secret, puis activer le fournisseur.');
console.log(`  3. Authentication → URL Configuration : Site URL ${origin}/`);
console.log(`     Redirect URLs : ${origin}/**, reussiteoffline://auth-callback`);
console.log('\nPuis relancer : npm run google:check');
process.exit(1);
