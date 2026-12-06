import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Send,
  ShieldCheck,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_OWNER_SETTINGS } from '../lib/owner';
import {
  availablePaymentMethods,
  formatFcfa,
  formatPhoneNumber,
  getPaymentNumber,
  getPremiumPlan,
  isValidPhoneNumber,
  latestOrderForProfile,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  PREMIUM_PLANS,
  premiumDaysLeft,
  type PaymentMethodMeta,
} from '../lib/payments';
import { PaymentMethodId, PremiumPlanId } from '../types';

const METHOD_ICON: Record<PaymentMethodId, typeof Smartphone> = {
  airtel_money: Smartphone,
  moov_money: Wallet,
  especes_agent: Wallet,
};

/**
 * v43.0 — Paiement de Réussite Plus par Mobile Money (Airtel Money, Moov Money)
 * ou en espèces auprès d’un agent agréé. Le propriétaire reçoit les fonds sur les
 * numéros qu’il a lui-même configurés dans son espace, puis valide la demande.
 */
export const PremiumPaymentScreen: React.FC = () => {
  const {
    state,
    activeProfile,
    isOwner,
    navigate,
    paymentOrders,
    createPaymentOrder,
    premiumUnlocked,
    notify,
  } = useApp();

  const settings = state.ownerSettings ?? DEFAULT_OWNER_SETTINGS;
  const methods = useMemo(() => availablePaymentMethods(settings), [settings]);
  const [planId, setPlanId] = useState<PremiumPlanId>('mois');
  const [method, setMethod] = useState<PaymentMethodId | null>(methods[0]?.id ?? null);
  const [senderNumber, setSenderNumber] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);

  const plan = getPremiumPlan(planId);
  const selectedMethod: PaymentMethodMeta | null =
    methods.find((item) => item.id === method) ?? methods[0] ?? null;
  const receivingNumber = selectedMethod ? getPaymentNumber(selectedMethod.id, settings) : '';
  const myOrders = useMemo(
    () => paymentOrders.filter((order) => order.profileId === activeProfile?.id),
    [paymentOrders, activeProfile?.id]
  );
  const myLatest = activeProfile ? latestOrderForProfile(paymentOrders, activeProfile.id) : undefined;
  const daysLeft = premiumDaysLeft(activeProfile);
  const justSubmitted = lastOrderId ? myOrders.find((order) => order.id === lastOrderId) : undefined;

  const handleCopy = (value: string, label: string) => {
    if (!value) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(value).then(
        () => notify(`${label} copié : ${value}`, 'success'),
        () => notify(`Copie impossible — note le ${label} : ${value}`, 'warning')
      );
      return;
    }
    notify(`${label} : ${value}`, 'info');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedMethod) {
      setErrors(['Aucun moyen de paiement n’est configuré pour le moment.']);
      return;
    }
    setSubmitting(true);
    const res = await createPaymentOrder({
      planId,
      method: selectedMethod.id,
      senderNumber,
      reference,
      note,
    });
    setSubmitting(false);
    if (res.ok && res.order) {
      setErrors([]);
      setLastOrderId(res.order.id);
      setReference('');
      setNote('');
    } else {
      setErrors(res.errors.length > 0 ? res.errors : ['Paiement non enregistré.']);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <button
        type="button"
        onClick={() => navigate('library')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour
      </button>

      <header className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-white p-5 shadow-sm dark:border-amber-800 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
              <Crown className="h-3.5 w-3.5" />
              Réussite Plus
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-white">
              Payer mon abonnement Premium
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              {settings.paymentInstructions ||
                'Envoie le montant exact au numéro indiqué, puis saisis l’identifiant de transaction reçu par SMS. Ton accès est activé après vérification par le propriétaire.'}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs dark:border-amber-800 dark:bg-slate-900">
            <p className="font-bold text-slate-900 dark:text-white">Mon accès</p>
            {premiumUnlocked ? (
              <p className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isOwner ? 'Propriétaire — accès illimité' : `Premium actif · ${daysLeft} jour(s) restant(s)`}
              </p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" /> Plan gratuit
              </p>
            )}
          </div>
        </div>
      </header>

      {justSubmitted && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
          <p className="flex items-center gap-1.5 font-extrabold">
            <CheckCircle2 className="h-4 w-4" />
            Demande envoyée — en attente de validation
          </p>
          <p className="mt-1 text-xs">
            Référence <strong>{justSubmitted.reference}</strong> · {formatFcfa(justSubmitted.amountFcfa)} ·{' '}
            {PAYMENT_METHOD_LABEL[justSubmitted.method]}. L’accès Premium est activé dès que le propriétaire a vérifié la
            réception du paiement (généralement sous quelques heures).
          </p>
        </div>
      )}

      {/* Tarifs */}
      <section className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          1. Choisis ta formule
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {PREMIUM_PLANS.map((item) => {
            const active = item.id === planId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPlanId(item.id)}
                className={`rounded-2xl border-2 p-4 text-left transition ${
                  active
                    ? 'border-amber-500 bg-amber-50 dark:border-amber-500 dark:bg-amber-950/40'
                    : 'border-slate-200 bg-white hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">{item.label}</span>
                  {item.highlight && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                      Populaire
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                  {item.priceFcfa.toLocaleString('fr-FR')} FCFA
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.durationDays} jours</p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{item.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Moyens de paiement */}
      <section className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          2. Choisis ton moyen de paiement
        </h2>
        {methods.length === 0 ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4" />
              Aucun moyen de paiement n’est configuré pour le moment.
            </p>
            <p className="mt-1 text-xs">
              {isOwner
                ? 'Renseigne tes numéros Airtel Money et Moov Money dans ton espace Propriétaire → onglet « Paiements Mobile Money ».'
                : 'Le propriétaire doit d’abord enregistrer ses numéros de réception. Réessaie un peu plus tard.'}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => navigate('owner-hub')}
                className="mt-3 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                Configurer mes numéros de réception
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {methods.map((item) => {
              const active = selectedMethod?.id === item.id;
              const Icon = METHOD_ICON[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMethod(item.id)}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Icon className="h-4 w-4 text-emerald-600" />
                    {item.label}
                  </span>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{item.network}</p>
                  <p className="mt-2 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    {formatPhoneNumber(getPaymentNumber(item.id, settings))}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {selectedMethod && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            3. Envoie {formatFcfa(plan.priceFcfa)} et déclare ton paiement
          </h2>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Numéro {selectedMethod.label} qui reçoit le paiement
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                {formatPhoneNumber(receivingNumber) || 'Non configuré'}
              </span>
              {receivingNumber && (
                <button
                  type="button"
                  onClick={() => handleCopy(formatPhoneNumber(receivingNumber), 'Numéro')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Copy className="h-3 w-3" /> Copier
                </button>
              )}
              {selectedMethod.id !== 'especes_agent' && settings[selectedMethod.holderField] ? (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Titulaire : {String(settings[selectedMethod.holderField])}
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {selectedMethod.hint} Montant exact : <strong>{formatFcfa(plan.priceFcfa)}</strong> pour{' '}
              {plan.label.toLowerCase()}. Conserve le SMS de confirmation.
            </p>
            {selectedMethod.id === 'especes_agent' && settings.cashAgentInstructions && (
              <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                {settings.cashAgentInstructions}
              </p>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                Numéro depuis lequel tu as payé
                <input
                  type="tel"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder={selectedMethod.placeholder}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  required
                />
                <span className="mt-1 block text-[10px] font-normal text-slate-500">
                  {senderNumber && !isValidPhoneNumber(senderNumber)
                    ? 'Numéro incomplet : 8 chiffres attendus (ex. 66 12 34 56).'
                    : 'Il sert au propriétaire pour retrouver ton transfert.'}
                </span>
              </label>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                Identifiant de la transaction (SMS)
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Ex. MP240612.1234.A56789"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  required
                  minLength={4}
                />
                <span className="mt-1 block text-[10px] font-normal text-slate-500">
                  Visible dans le SMS de confirmation de l’opérateur.
                </span>
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Message au propriétaire (facultatif)
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Ex. Paiement envoyé à 14 h 20 depuis le numéro de mon père."
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            {errors.length > 0 && (
              <ul className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                {errors.map((error) => (
                  <li key={error} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {error}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Aucun numéro de carte n’est demandé : tu paies directement à l’opérateur.
              </p>
              <button
                type="submit"
                disabled={submitting || methods.length === 0}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Envoi...' : `J’ai payé ${formatFcfa(plan.priceFcfa)}`}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Mes demandes */}
      <section className="space-y-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Mes demandes de paiement
        </h2>
        {myOrders.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Aucune demande pour le moment. Ton historique apparaîtra ici, même sans connexion.
          </p>
        ) : (
          <ul className="space-y-2">
            {myOrders.slice(0, 8).map((order) => {
              const statusIcon =
                order.status === 'valide' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : order.status === 'refuse' ? (
                  <XCircle className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                );
              const statusClass =
                order.status === 'valide'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : order.status === 'refuse'
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-amber-700 dark:text-amber-400';
              return (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {getPremiumPlan(order.planId).label} · {formatFcfa(order.amountFcfa)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {PAYMENT_METHOD_LABEL[order.method]} · réf. {order.reference} ·{' '}
                      {new Date(order.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                    {order.ownerNote && (
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Propriétaire : {order.ownerNote}
                      </p>
                    )}
                  </div>
                  <span className={`inline-flex items-center gap-1 font-bold ${statusClass}`}>
                    {statusIcon}
                    {PAYMENT_STATUS_LABEL[order.status]}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {myLatest && myLatest.status === 'en_attente' && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Ta demande du {new Date(myLatest.createdAt).toLocaleString('fr-FR')} est en cours de vérification.
          </p>
        )}
      </section>
    </div>
  );
};
