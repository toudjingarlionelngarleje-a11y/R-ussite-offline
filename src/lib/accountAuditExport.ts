import type { UserProfile } from '../types';
import type { CloudAccountReport } from './cloudAccountLedger';
import { APP_VERSION } from './appVersion';

/**
 * v77.1 — **contrat d’export** partagé entre l’application et l’outil Elixir
 * `tools/account_audit`.
 *
 * Le bouton « Télécharger la sauvegarde » produit exactement cette structure :
 * elle ne contient **aucun secret** (ni mot de passe, ni code de secours), et
 * l’outil Elixir la relit pour vérifier que tous les comptes sont présents,
 * identifiables et confirmés dans le Cloud.
 */

export const ACCOUNT_AUDIT_SCHEMA = 'account-audit-1';
export const ACCOUNT_AUDIT_TOOL = 'tools/account_audit';

export interface AccountAuditExportLine {
  id: string;
  name: string;
  email: string;
  category: string;
  studyLevel: string;
  examId: string;
  plan: string;
  createdAt: string;
  onboardingCompleted: boolean;
  authProvider: 'password' | 'google';
  /**
   * Vrai si un mot de passe utilisable est enregistré pour ce compte. Seule la
   * **présence** est exportée : jamais l’empreinte, jamais le secret.
   */
  passwordPresent: boolean;
  cloudStatus: string;
  cloudSavedAt: string | null;
}

export interface AccountAuditExport {
  application: string;
  kind: 'sauvegarde-comptes';
  schemaVersion: string;
  version: string;
  exportedAt: string;
  totalAccounts: number;
  cloudConfirmed: number;
  accounts: AccountAuditExportLine[];
  audit: {
    tool: string;
    command: string;
    note: string;
  };
}

/**
 * Construit l’export de sauvegarde des comptes.
 *
 * Fonction pure et déterministe : la date d’export peut être fournie, ce qui
 * rend l’export testable et comparable.
 */
export function buildAccountAuditExport(params: {
  profiles: UserProfile[];
  cloudAccounts: CloudAccountReport;
  exportedAt?: string;
}): AccountAuditExport {
  const { profiles, cloudAccounts } = params;
  const exportedAt = params.exportedAt ?? new Date().toISOString();

  const accounts: AccountAuditExportLine[] = profiles.map((profile) => {
    const email = profile.email.trim().toLowerCase();
    const entry = cloudAccounts.entries.find((item) => item.email === email);
    return {
      id: profile.id,
      name: profile.name,
      email,
      category: profile.category,
      studyLevel: profile.studyLevel,
      examId: profile.examId,
      plan: profile.plan,
      createdAt: profile.createdAt,
      onboardingCompleted: profile.onboardingCompleted,
      authProvider: profile.authProvider === 'google' ? 'google' : 'password',
      passwordPresent:
        Boolean(profile.passwordHash) && profile.passwordHash !== 'demo_hashed_local',
      cloudStatus: entry?.status ?? 'pending',
      cloudSavedAt: entry?.lastSavedAt ?? null,
    };
  });

  return {
    application: 'Reussite Offline',
    kind: 'sauvegarde-comptes',
    schemaVersion: ACCOUNT_AUDIT_SCHEMA,
    version: APP_VERSION,
    exportedAt,
    totalAccounts: accounts.length,
    cloudConfirmed: cloudAccounts.savedInCloud,
    accounts,
    audit: {
      tool: ACCOUNT_AUDIT_TOOL,
      command: 'npm run audit:comptes -- --file <ce-fichier>.json',
      note: 'Liste des comptes reconstituée depuis l’appareil : aucun mot de passe ni code secret n’est inclus.',
    },
  };
}

/** Nom de fichier proposé pour le téléchargement. */
export function accountAuditExportFileName(exportedAt: string): string {
  const date = exportedAt.slice(0, 10);
  return `sauvegarde-comptes-${date}.json`;
}
