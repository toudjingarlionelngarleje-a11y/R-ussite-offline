/**
 * v74.0 — Bannière de consentement.
 *
 * Affichée tant que l’élève n’a pas fait de choix pour la version courante de
 * la politique. Aucun traitement non nécessaire (mesure d’usage, communications)
 * ne démarre avant un accord explicite ; « Refuser » est aussi simple que
 * « Accepter ».
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Cookie, Settings2, ShieldCheck } from 'lucide-react';
import {
  ConsentCategoryId,
  CONSENT_CATEGORIES,
  DEFAULT_CHOICES,
  hasValidConsent,
  readConsent,
  subscribeConsent,
  writeConsent,
} from '../lib/consent';
import { useApp } from '../context/AppContext';

export const CookieConsentBanner: React.FC = () => {
  const { navigate, screen } = useApp();
  const [visible, setVisible] = useState(() => !hasValidConsent());
  const [expanded, setExpanded] = useState(false);
  const [choices, setChoices] = useState(() => readConsent()?.choices ?? DEFAULT_CHOICES);
  const [saved, setSaved] = useState(false);

  useEffect(() => subscribeConsent(() => setVisible(!hasValidConsent())), []);
  useEffect(() => {
    setVisible(!hasValidConsent());
  }, [screen]);

  const optionalCategories = useMemo(
    () => CONSENT_CATEGORIES.filter((category) => !category.required),
    []
  );

  const decide = (kind: 'all' | 'essential' | 'custom') => {
    const next =
      kind === 'all'
        ? { necessary: true as const, measurement: true, communications: true }
        : kind === 'essential'
          ? { necessary: true as const, measurement: false, communications: false }
          : { necessary: true as const, measurement: choices.measurement, communications: choices.communications };
    writeConsent({ choices: next, source: 'banner' });
    setSaved(true);
    setVisible(false);
  };

  // Sur la page de politique, c’est son panneau de choix qui commande :
  // deux jeux de boutons superposés seraient illisibles sur un téléphone.
  if (!visible || saved || screen === 'privacy-policy') return null;

  return (
    <div
      className="no-print fixed inset-x-0 bottom-0 z-[60] px-2 pb-2 sm:px-4 sm:pb-4"
      style={{
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        maxHeight: '90vh',
      }}
      role="dialog"
      aria-live="polite"
      aria-label="Consentement aux cookies et au traitement des données"
      data-testid="consent-banner"
    >
      <div
        className="mx-auto max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        style={{ maxHeight: 'calc(90vh - 1rem)' }}
      >
        <div className="flex items-start gap-3 px-4 py-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
            <Cookie className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
              Ton accord avant toute collecte
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Nova Éducation n’utilise que le stockage <strong>strictement nécessaire</strong> (session,
              cours, progression, notes) pour fonctionner. La mesure d’usage et les communications
              attendent ton accord. Aucun cookie publicitaire, aucune revente de données.{' '}
              <button
                type="button"
                onClick={() => navigate('privacy-policy')}
                className="font-bold text-blue-700 underline underline-offset-2 dark:text-blue-300"
                data-testid="consent-policy-link"
              >
                Politique de confidentialité et cookies
              </button>
            </p>

            {expanded && (
              <div className="mt-3 space-y-2.5" data-testid="consent-categories">
                {CONSENT_CATEGORIES.map((category) => {
                  const checked =
                    category.required ||
                    (category.id === 'measurement' ? choices.measurement : choices.communications);
                  return (
                    <label
                      key={category.id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={category.required}
                        onChange={(event) => {
                          const id = category.id as ConsentCategoryId;
                          if (category.required) return;
                          setChoices((prev) => ({ ...prev, [id]: event.target.checked }));
                        }}
                        className="mt-0.5 h-4 w-4 accent-blue-700"
                        data-testid={`consent-toggle-${category.id}`}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold text-slate-900 dark:text-white">
                          {category.label}
                          {category.required && (
                            <em className="ml-1 text-[10px] font-bold not-italic text-slate-500">
                              (obligatoire)
                            </em>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {category.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => decide('all')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800"
                data-testid="consent-accept-all"
              >
                <Check className="h-4 w-4" /> Tout accepter
              </button>
              <button
                type="button"
                onClick={() => decide('essential')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                data-testid="consent-refuse"
              >
                <ShieldCheck className="h-4 w-4" /> Refuser le non-essentiel
              </button>
              {expanded ? (
                <button
                  type="button"
                  onClick={() => decide('custom')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-3.5 py-2 text-xs font-extrabold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
                  data-testid="consent-save-choices"
                >
                  <Check className="h-4 w-4" /> Enregistrer mes choix
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  data-testid="consent-customize"
                >
                  <Settings2 className="h-4 w-4" /> Personnaliser
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
