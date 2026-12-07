/**
 * v74.0 — Politique de confidentialité et de cookies.
 *
 * Page publique (accessible sans compte) : ce que l’application collecte,
 * pourquoi, avec quels outils, combien de temps, et comment retirer son accord.
 * Les choix de consentement peuvent être modifiés directement ici.
 */
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Cookie,
  Database,
  Download,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CONSENT_CATEGORIES,
  DEFAULT_CHOICES,
  POLICY_CONTACT_EMAIL,
  POLICY_UPDATED_AT,
  POLICY_VERSION,
  clearConsent,
  describeConsent,
  readConsent,
  subscribeConsent,
  writeConsent,
} from '../lib/consent';

interface PolicySection {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: { head: string[]; rows: string[][] };
}

const COLLECTED: PolicySection['table'] = {
  head: ['Donnée', 'Pourquoi', 'Où / avec quel outil', 'Conservée'],
  rows: [
    [
      'Nom, e-mail, mot de passe (haché PBKDF2-SHA256, 120 000 itérations)',
      'Créer ton compte et te reconnecter sur un autre appareil',
      'Base de données Cloud Supabase (table « user_profiles »)',
      'Tant que le compte existe',
    ],
    [
      'Profil d’étude : catégorie, pays, niveau, examen visé, date d’examen, objectif',
      'Adapter les matières, le planning et le coach',
      'Cloud Supabase + appareil',
      'Tant que le compte existe',
    ],
    [
      'Progression : sessions, scores, cours terminés, flashcards, notes, favoris, surlignages, planning',
      'Te montrer tes statistiques et reprendre où tu t’es arrêté',
      'Cloud Supabase + stockage local (IndexedDB / localStorage)',
      'Tant que le compte existe',
    ],
    [
      'Téléchargements (matières, annales, fiches) et taille occupée',
      'Savoir ce qui est déjà sur ton appareil et gérer l’espace',
      'Stockage local uniquement',
      'Jusqu’à suppression par toi',
    ],
    [
      'Choix de consentement (date, version de la politique, catégories acceptées)',
      'Prouver ton accord et respecter tes refus',
      'Appareil + Cloud Supabase (colonne « consent »)',
      'Tant que le compte existe',
    ],
    [
      'Journal de sécurité local (tentatives de connexion, blocages anti-intrusion)',
      'Protéger ton compte (anti-bruteforce, pare-feu applicatif)',
      'Appareil uniquement',
      '60 derniers événements',
    ],
    [
      'Journaux techniques du site (adresse IP, navigateur, date, page demandée)',
      'Servir le site, bloquer les attaques et diagnostiquer les pannes',
      'Hébergeur Vercel',
      'Quelques jours à 30 jours (politique de l’hébergeur)',
    ],
    [
      'Journaux du téléchargement de l’APK',
      'Fournir le fichier d’installation et son empreinte SHA-256',
      'CDN jsDelivr (miroir de secours) et GitHub Releases',
      'Selon les journaux du CDN',
    ],
  ],
};

const STORAGE_KEYS: PolicySection['table'] = {
  head: ['Stockage local', 'Contenu', 'Catégorie'],
  rows: [
    ['reussite-offline-db (IndexedDB)', 'Profil, progression, notes, favoris, contenu du catalogue', 'Strictement nécessaire'],
    ['reussite_offline_fallback_v1', 'Copie de secours des données si IndexedDB est indisponible', 'Strictement nécessaire'],
    ['reussite_consent_v1', 'Tes choix de consentement (date + version)', 'Strictement nécessaire'],
    ['reussite-offline-secure-* (Service Worker)', 'Fichiers de l’application mis en cache pour s’ouvrir vite', 'Strictement nécessaire'],
    ['reussite-offline-cloud-accounts-v1', 'Registre de sauvegarde des comptes dans le Cloud', 'Strictement nécessaire'],
    ['reussite_offline_practical_progress_v1, reussite_offline_2fa_*', 'Brouillons d’exercices, session de double authentification', 'Strictement nécessaire'],
  ],
};

const SECTIONS: PolicySection[] = [
  {
    id: 'principe',
    title: '1. Le principe : rien ne part sans ton accord',
    paragraphs: [
      'Nova Éducation est une application de révision. Nous ne vendons aucune donnée, nous n’affichons pas de publicité et nous n’utilisons aucun traceur publicitaire.',
      'À la première ouverture, une bannière te demande ton choix. Tant que tu n’as pas répondu, seuls les traitements strictement nécessaires au fonctionnement sont actifs (connexion, contenu, progression). La mesure d’usage et les communications restent éteintes.',
      'Tu peux changer d’avis à tout moment : les boutons de cette page enregistrent un nouveau choix immédiatement.',
    ],
  },
  {
    id: 'collecte',
    title: '2. Ce que l’application collecte, pourquoi et avec quel outil',
    table: COLLECTED,
    paragraphs: [
      'Aucune donnée sensible (santé, religion, opinions politiques, données biométriques) n’est demandée ni collectée.',
    ],
  },
  {
    id: 'cookies',
    title: '3. Cookies et stockage local',
    paragraphs: [
      'L’application ne dépose aucun cookie publicitaire et aucun cookie de mesure tiers. La connexion utilise le stockage local du navigateur, pas de cookie de suivi.',
      'Les éléments ci-dessous sont stockés sur ton appareil. Les trois premiers sont indispensables : sans eux, l’application ne peut ni s’ouvrir ni conserver ton travail.',
    ],
    table: STORAGE_KEYS,
  },
  {
    id: 'outils',
    title: '4. Les outils que nous utilisons',
    bullets: [
      'Supabase — base de données Cloud des comptes et de la progression (hébergement sécurisé, accès chiffré en HTTPS).',
      'Vercel — hébergement du site et journaux techniques de connexion.',
      'jsDelivr et GitHub — miroir de téléchargement de l’application Android et publication des versions.',
      'Service Worker du navigateur — cache local qui permet d’ouvrir l’application sans réseau.',
      'Google (optionnel) — la connexion Google est proposée dans l’application mais reste désactivée tant que le Propriétaire ne l’active pas ; dans ce cas, ton compte Google n’est jamais contacté.',
      'Aucun outil de publicité, aucun revendeur de données, aucune régie publicitaire, aucun pixel de réseau social.',
    ],
  },
  {
    id: 'base-legale',
    title: '5. Base légale et durées',
    bullets: [
      'Compte et progression : exécution du service que tu demandes (contrat).',
      'Sécurité, journaux techniques : intérêt légitime à protéger le service et les comptes.',
      'Mesure d’usage et communications : ton consentement, révocable à tout moment.',
      'Suppression : tes données restent tant que ton compte existe. « Supprimer mon compte » efface le profil local et la ligne Cloud ; les journaux de l’hébergeur s’effacent selon leur durée propre (quelques jours à 30 jours).',
    ],
  },
  {
    id: 'droits',
    title: '6. Tes droits',
    bullets: [
      'Accès et portabilité : « Exporter mes données » produit un fichier JSON de ton profil et de ta progression.',
      'Rectification : modifie ton profil, ton examen, ton planning depuis l’application.',
      'Effacement : « Supprimer mon compte » retire le compte de l’appareil et du Cloud.',
      'Retrait du consentement : les boutons de cette page, ou la bannière, enregistrent ton nouveau choix.',
      'Opposition et réclamation : écris-nous, nous répondons sous 30 jours.',
    ],
  },
  {
    id: 'mineurs',
    title: '7. Élèves mineurs',
    paragraphs: [
      'L’application sert des lycéens et des étudiants. Si tu as moins de 15 ans, demande à un parent ou à un tuteur de lire cette politique avec toi avant de créer ton compte : seul son accord permet l’enregistrement de ton profil dans le Cloud.',
    ],
  },
  {
    id: 'securite',
    title: '8. Sécurité',
    bullets: [
      'Mots de passe hachés (PBKDF2-SHA256, 120 000 itérations) : personne, pas même nous, ne peut les lire.',
      'Transport chiffré en HTTPS, en-têtes de sécurité (CSP, HSTS, anti-clickjacking).',
      'Pare-feu applicatif anti-intrusion, plafond anti-bruteforce, double authentification facultative.',
      'Les données restent accessibles hors connexion sur ton appareil ; aucune donnée n’est revendue ou transmise à des fins publicitaires.',
    ],
  },
  {
    id: 'contact',
    title: '9. Nous contacter',
    paragraphs: [
      `Responsable du traitement : l’équipe Nova Éducation. Contact : ${POLICY_CONTACT_EMAIL}.`,
      `Politique mise à jour le ${POLICY_UPDATED_AT} — version ${POLICY_VERSION}. Toute modification importante redemande ton consentement.`,
    ],
  },
];

export const PrivacyPolicyScreen: React.FC = () => {
  const { navigate, activeProfile, exportUserData } = useApp();
  const [record, setRecord] = useState(() => readConsent());
  const [choices, setChoices] = useState(() => readConsent()?.choices ?? DEFAULT_CHOICES);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => subscribeConsent((next) => setRecord(next)), []);

  const save = (kind: 'all' | 'essential' | 'custom') => {
    const next =
      kind === 'all'
        ? { necessary: true as const, measurement: true, communications: true }
        : kind === 'essential'
          ? { necessary: true as const, measurement: false, communications: false }
          : choices;
    const saved = writeConsent({ choices: next, source: 'policy' });
    setChoices(saved.choices);
    setSavedAt(saved.decidedAt);
  };

  const withdraw = () => {
    clearConsent();
    setRecord(null);
    setChoices(DEFAULT_CHOICES);
    setSavedAt(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => {
              // L’adresse redevient celle de l’application (la politique a la sienne : /confidentialite).
              try {
                window.history.replaceState({}, '', '/');
              } catch {
                /* ignore */
              }
              navigate(activeProfile ? 'privacy' : 'auth');
            }}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" /> Retour
          </button>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Politique de confidentialité et de cookies
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Ce que Nova Éducation collecte, pourquoi, avec quels outils — et comment dire non.
            Version {POLICY_VERSION} · mise à jour le {POLICY_UPDATED_AT}.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5" /> Aucune publicité · aucune revente
        </span>
      </div>

      {/* État du consentement et contrôle direct */}
      <section
        className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30"
        data-testid="policy-consent-panel"
      >
        <p className="flex items-center gap-2 text-sm font-extrabold text-blue-950 dark:text-blue-100">
          <Cookie className="h-4 w-4" /> Ton consentement
        </p>
        <p className="mt-1 text-xs text-blue-900/90 dark:text-blue-200/90" data-testid="policy-consent-status">
          {record
            ? `Enregistré le ${new Date(record.decidedAt).toLocaleString('fr-FR')} — ${describeConsent(record)}.`
            : 'Aucun choix enregistré pour cette version : seuls les traitements nécessaires sont actifs.'}
        </p>

        <div className="mt-3 space-y-2">
          {CONSENT_CATEGORIES.map((category) => {
            const checked =
              category.required ||
              (category.id === 'measurement' ? choices.measurement : choices.communications);
            return (
              <label
                key={category.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-200 bg-white px-3 py-2 dark:border-blue-900 dark:bg-slate-900"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={category.required}
                  onChange={(event) =>
                    setChoices((prev) => ({
                      ...prev,
                      [category.id]: event.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-blue-700"
                  data-testid={`policy-toggle-${category.id}`}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-extrabold text-slate-900 dark:text-white">
                    {category.label}
                    {category.required && (
                      <em className="ml-1 text-[10px] font-bold not-italic text-slate-500">(obligatoire)</em>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {category.description}
                  </span>
                  <span className="mt-1 block text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                    Outils : {category.tools.join(' · ')}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => save('all')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800"
            data-testid="policy-accept-all"
          >
            <CheckCircle2 className="h-4 w-4" /> Tout accepter
          </button>
          <button
            type="button"
            onClick={() => save('essential')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            data-testid="policy-refuse"
          >
            <XCircle className="h-4 w-4" /> Refuser le non-essentiel
          </button>
          <button
            type="button"
            onClick={() => save('custom')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-xs font-extrabold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
            data-testid="policy-save-choices"
          >
            <CheckCircle2 className="h-4 w-4" /> Enregistrer mes choix
          </button>
          {record && (
            <button
              type="button"
              onClick={withdraw}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
              data-testid="policy-withdraw"
            >
              <Trash2 className="h-4 w-4" /> Retirer mon consentement
            </button>
          )}
        </div>
        {savedAt && (
          <p className="mt-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
            Choix enregistré le {new Date(savedAt).toLocaleString('fr-FR')}.
          </p>
        )}
      </section>

      {SECTIONS.map((section) => (
        <section
          key={section.id}
          id={`policy-${section.id}`}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{section.title}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph} className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {paragraph}
            </p>
          ))}
          {section.bullets && (
            <ul className="mt-2 space-y-1.5">
              {section.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          )}
          {section.table && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[42rem] border-collapse text-left text-[11px]">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    {section.table.head.map((cell) => (
                      <th
                        key={cell}
                        className="border border-slate-200 px-2 py-1.5 font-extrabold text-slate-800 dark:border-slate-700 dark:text-slate-100"
                      >
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, index) => (
                        <td
                          key={`${row[0]}-${index}`}
                          className={`border border-slate-200 px-2 py-1.5 align-top dark:border-slate-700 ${
                            index === 0
                              ? 'font-bold text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      {/* Actions concrètes sur les données */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          10. Exercer tes droits en un geste
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportUserData()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            data-testid="policy-export"
          >
            <Download className="h-4 w-4" /> Exporter mes données
          </button>
          <button
            type="button"
            onClick={() => navigate(activeProfile ? 'privacy' : 'auth')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            <Lock className="h-4 w-4" /> Réglages de confidentialité
          </button>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          La suppression du compte efface le profil de l’appareil et sa ligne dans le Cloud. Elle est
          définitive : exports et notes comprises.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <Mail className="h-3.5 w-3.5" /> {POLICY_CONTACT_EMAIL}
          <span className="mx-1">·</span>
          <Database className="h-3.5 w-3.5" /> Supabase
          <span className="mx-1">·</span>
          <Cloud className="h-3.5 w-3.5" /> Vercel
        </p>
      </section>
    </div>
  );
};
