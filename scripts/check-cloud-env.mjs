#!/usr/bin/env node
/**
 * v80.30 — Garde-fou de build : aucun bundle ne part sans identifiants Cloud.
 *
 * Défaut corrigé : les APK v80.24 → v80.29 ont été construits dans un
 * environnement sans `.env` (fichier ignoré par Git). Le bundle ne contenait
 * donc ni `VITE_SUPABASE_URL` ni `VITE_SUPABASE_ANON_KEY`, et le téléphone
 * affichait :
 *
 *   « Cloud non configuré sur cette installation — Cette copie de
 *     l'application ne contient pas les identifiants Cloud. »
 *
 * Le site, lui, fonctionnait : Vercel fournit ces variables au build. Seul le
 * build local (donc l'APK) était nu, et rien ne le signalait.
 *
 * Ce script lit les mêmes fichiers que Vite (`process.env`, `.env`,
 * `.env.local`, `.env.production`, `.env.production.local`) et refuse de
 * laisser construire si l'un des deux identifiants manque ou ne ressemble pas
 * à ce qu'il doit être.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];

/** Vite : les variables déjà présentes dans l'environnement gagnent. */
export function readCloudEnv(root = ROOT, mode = 'production') {
  const values = {};
  for (const file of FILES) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    const text = readFileSync(path, 'utf8');
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed
        .slice(eq + 1)
        .trim()
        .replace(/^["']|["']$/g, '');
      if (key) values[key] = value;
    }
  }
  // L'environnement réel (Vercel, CI, ligne de commande) reste prioritaire.
  for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) {
    if (process.env[key]) values[key] = process.env[key];
  }
  values.__mode = mode;
  return values;
}

export function isCloudUrl(value) {
  return typeof value === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(value.trim());
}

/** Clé anon : JWT dont la charge utile porte `"role":"anon"`. */
export function isAnonKey(value) {
  const raw = (value ?? '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload?.role === 'anon' || payload?.role === 'authenticated';
  } catch {
    return false;
  }
}

export function checkCloudEnv(values = readCloudEnv()) {
  const problems = [];
  if (!isCloudUrl(values.VITE_SUPABASE_URL)) {
    problems.push(
      'VITE_SUPABASE_URL manquante ou invalide (attendu : https://<projet>.supabase.co)'
    );
  }
  if (!isAnonKey(values.VITE_SUPABASE_ANON_KEY)) {
    problems.push('VITE_SUPABASE_ANON_KEY manquante ou invalide (clé anon, rôle « anon »)');
  }
  return { ok: problems.length === 0, problems, url: values.VITE_SUPABASE_URL ?? '' };
}

if (process.argv[1] && process.argv[1].endsWith('check-cloud-env.mjs')) {
  const values = readCloudEnv();
  const { ok, problems, url } = checkCloudEnv(values);
  if (!ok) {
    console.error('❌ Build refusé : identifiants Cloud absents.');
    for (const problem of problems) console.error(`   • ${problem}`);
    console.error(
      '\n   Le fichier .env.production versionné fournit ces deux valeurs publiques.\n' +
        '   Sans elles, l’application livrée affiche « Cloud non configuré » et aucun\n' +
        '   compte ne peut être enregistré (c’était le défaut des APK v80.24 → v80.29).'
    );
    process.exit(1);
  }
  console.log(`   identifiants Cloud présents (${url})`);
}
