/**
 * v76.1 — Validation stricte des points d’entrée (zod).
 *
 * Un seul endroit définit ce qu’est une entrée acceptable : e-mail, mot de
 * passe, nom, note, identifiants. Les écrans, le contexte applicatif et la
 * couche Cloud utilisent ces schémas au lieu de conditions dispersées.
 *
 * Règle : la validation **côté client** améliore les messages et évite les
 * appels inutiles. La validation qui fait autorité reste **côté serveur**
 * (RLS par `auth.uid()`, fonctions `security definer`, proxy filtrant).
 */
import { z } from 'zod';

/* ------------------------------------------------------------------ limites */

export const LIMITS = {
  email: 254,
  passwordMin: 8,
  passwordMax: 128,
  name: 80,
  note: 4_000,
  category: 64,
  identifier: 128,
  query: 512,
} as const;

/** Caractères de contrôle : jamais dans une entrée utilisateur. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const noControl = (value: string) => !CONTROL.test(value);
const CONTROL_MESSAGE = 'Caractères de contrôle interdits.';

/* ------------------------------------------------------------- primitives */

/**
 * E-mail : normalisé (espaces retirés, minuscules), format strict, pas de
 * forme « Nom <adresse> », pas de caractère de contrôle.
 */
export const emailSchema = z
  .string()
  .max(LIMITS.email, 'Adresse e-mail trop longue.')
  .transform((value) => value.trim().toLowerCase())
  .refine(noControl, CONTROL_MESSAGE)
  .refine(
    (value) => /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[a-z]{2,}$/.test(value),
    'Adresse e-mail invalide (exemple : nom@domaine.com).'
  );

/** Mot de passe d’un compte existant : aucune longueur minimale rétroactive. */
export const loginPasswordSchema = z
  .string()
  .min(1, 'Saisis ton mot de passe.')
  .max(LIMITS.passwordMax, `Mot de passe limité à ${LIMITS.passwordMax} caractères.`)
  .refine(noControl, CONTROL_MESSAGE);

/** Nouveau mot de passe (inscription, changement, réinitialisation). */
export const newPasswordSchema = z
  .string()
  .min(LIMITS.passwordMin, `Le mot de passe doit contenir au moins ${LIMITS.passwordMin} caractères.`)
  .max(LIMITS.passwordMax, `Mot de passe limité à ${LIMITS.passwordMax} caractères.`)
  .refine(noControl, CONTROL_MESSAGE)
  .refine(
    (value) => new Set(value).size >= 3,
    'Mot de passe trop simple : varie davantage les caractères.'
  );

/** Nom ou pseudo affiché. */
export const displayNameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .refine((value) => value.length >= 1, 'Indique ton nom ou un pseudo.')
  .refine((value) => value.length <= LIMITS.name, `Nom limité à ${LIMITS.name} caractères.`)
  .refine(noControl, CONTROL_MESSAGE)
  .refine((value) => !/[<>]/.test(value), 'Les caractères < et > sont interdits dans un nom.');

export const noteTextSchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value.length >= 1, 'La note est vide.')
  .refine((value) => value.length <= LIMITS.note, `Note limitée à ${LIMITS.note} caractères.`)
  .refine(noControl, CONTROL_MESSAGE);

export const categorySchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value.length >= 2, 'Choisis une catégorie.')
  .refine((value) => value.length <= LIMITS.category, 'Catégorie invalide.')
  .refine(noControl, CONTROL_MESSAGE);

/** Identifiant technique (examen, matière) : minuscules, chiffres, tirets. */
export const examIdSchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => /^[a-z0-9][a-z0-9-]{1,63}$/i.test(value), 'Identifiant d’examen invalide.');

/** Identifiant local de profil (ex. `profile-1712345678901`). */
export const profileIdSchema = z
  .string()
  .transform((value) => value.trim())
  .refine(
    (value) => value.length > 0 && value.length <= LIMITS.identifier && /^[A-Za-z0-9:.@_-]+$/.test(value),
    'Identifiant de profil invalide.'
  );

/** Référence de paiement / transaction (Mobile Money). */
export const paymentReferenceSchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => /^[A-Za-z0-9._-]{4,64}$/.test(value), 'Référence de transaction invalide (4 à 64 caractères).');

/* -------------------------------------------------------------- formulaires */

export const registrationInputSchema = z.object({
  name: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  category: categorySchema,
});

export const loginInputSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export const passwordResetCompleteSchema = z.object({
  password: newPasswordSchema,
});

export const profileIdentitySchema = z.object({
  id: profileIdSchema,
  email: emailSchema,
  name: displayNameSchema,
});

export type RegistrationInput = z.input<typeof registrationInputSchema>;
export type LoginInput = z.input<typeof loginInputSchema>;
export type NoteText = z.infer<typeof noteTextSchema>;

/* ----------------------------------------------------------------- helpers */

export type ValidationFailure = {
  ok: false;
  /** Message prêt à afficher, en français. */
  message: string;
  /** Champ fautif quand il est identifiable (`email`, `password`, …). */
  field?: string;
  /** Motif technique, jamais affiché à l’utilisateur. */
  code: string;
};

export type ValidationSuccess<T> = { ok: true; data: T };
export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

/**
 * Valide une entrée et renvoie soit la donnée normalisée, soit un message
 * d’erreur court (premier problème rencontré).
 */
export function validate<S extends z.ZodType>(
  schema: S,
  input: unknown
): ValidationResult<z.output<S>> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };

  const issue = parsed.error.issues[0];
  const field = issue?.path?.length ? String(issue.path[0]) : undefined;
  return {
    ok: false,
    message: issue?.message ?? 'Entrée invalide.',
    field,
    code: issue?.code ?? 'invalid',
  };
}

/** Version booléenne rapide, sans message. */
export function isValid<S extends z.ZodType>(schema: S, input: unknown): boolean {
  return schema.safeParse(input).success;
}

/**
 * Nettoie un texte libre avant stockage : retire les caractères de contrôle,
 * normalise les espaces et coupe à la longueur maximale.
 */
export function sanitizeText(value: unknown, maxLength = LIMITS.note): string {
  const raw = typeof value === 'string' ? value : '';
  return raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, maxLength);
}
