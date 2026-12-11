/**
 * v76.1 — Validation stricte de l’enveloppe des requêtes au proxy.
 *
 * Complète `security.mjs` (motifs d’attaque) par une validation de **forme**
 * avec zod : si la requête n’a pas la structure attendue, elle est refusée
 * avant tout traitement — même quand son contenu ne ressemble pas à une
 * attaque connue.
 *
 * Toute entrée reçue est traitée comme non fiable : rien n’est concaténé dans
 * une URL sans contrôle, aucun en-tête n’est recopié sans borne.
 */
import { z } from 'zod';

/** Caractères de contrôle, guillemets, chevrons et antislash : jamais dans un chemin. */
const FORBIDDEN_PATH = /[\u0000-\u001f\u007f<>"\\]/;

/** Longueur maximale d’un chemin Supabase relayé. */
export const MAX_PROXY_PATH = 512;
/** Longueur maximale d’une clé publique ou d’un jeton porté par un en-tête. */
export const MAX_HEADER_VALUE = 4096;

export const proxyPathSchema = z
  .string()
  .min(1, 'Chemin manquant.')
  .max(MAX_PROXY_PATH, 'Chemin trop long.')
  .refine((value) => !FORBIDDEN_PATH.test(value), 'Chemin invalide.');

export const methodSchema = z.enum(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'], {
  message: 'Méthode non autorisée.',
});

export const apikeySchema = z
  .string()
  .min(8, 'Clé publique absente ou invalide.')
  .max(MAX_HEADER_VALUE, 'Clé publique trop longue.')
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Clé publique invalide.');

export const originSchema = z
  .string()
  .max(512, 'Origine trop longue.')
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Origine invalide.');

/**
 * Type MIME d’un corps de requête : `type/sous-type` éventuellement suivi de
 * paramètres. Refuse tout ce qui n’est pas un type MIME (formes exotiques,
 * injections d’en-tête).
 */
export const contentTypeSchema = z
  .string()
  .max(200, 'Type de contenu trop long.')
  .refine(
    (value) => /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*(\s*;.*)?$/i.test(value),
    'Type de contenu invalide.'
  );

/** Taille annoncée d’un corps (Content-Length), si présente. */
export const contentLengthSchema = z
  .string()
  .max(20, 'Taille de corps invalide.')
  .refine((value) => /^\d+$/.test(value), 'Taille de corps invalide.')
  .transform((value) => Number(value));

/**
 * Valide une valeur et renvoie, en cas de refus, une réponse HTTP prête à être
 * émise : `{ ok: false, status, code, message }`.
 *
 * @param {import('zod').ZodType} schema
 * @param {unknown} input
 * @param {{ status?: number, code?: string }} [options]
 * @returns {{ ok: true, data: unknown } | { ok: false, status: number, code: string, message: string }}
 */
export function parseWith(schema, input, options = {}) {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  const issue = parsed.error.issues[0];
  return {
    ok: false,
    status: options.status ?? 400,
    code: options.code ?? 'WAF-SHAPE',
    message: issue?.message ?? 'Requête invalide.',
  };
}
