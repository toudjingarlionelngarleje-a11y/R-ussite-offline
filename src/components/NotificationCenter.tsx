import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, ChevronRight, Flame, Trash2, X } from 'lucide-react';
import { AppNotification, ScreenId } from '../types';
import { timeAgo } from '../lib/notifications';
import { useApp } from '../context/AppContext';

type Audience = 'user' | 'owner';

const KIND_STYLE: Record<string, { ring: string; bg: string }> = {
  'streak-start': { ring: 'ring-blue-200 dark:ring-blue-900', bg: 'bg-blue-50 dark:bg-blue-950/40' },
  'streak-risk': { ring: 'ring-orange-200 dark:ring-orange-900', bg: 'bg-orange-50 dark:bg-orange-950/40' },
  'streak-win': { ring: 'ring-emerald-200 dark:ring-emerald-900', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
  'owner-signup': { ring: 'ring-sky-200 dark:ring-sky-900', bg: 'bg-sky-50 dark:bg-sky-950/40' },
  'owner-payment-request': { ring: 'ring-amber-200 dark:ring-amber-900', bg: 'bg-amber-50 dark:bg-amber-950/40' },
  'owner-payment-paid': { ring: 'ring-emerald-200 dark:ring-emerald-900', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
  'owner-payment-refused': { ring: 'ring-rose-200 dark:ring-rose-900', bg: 'bg-rose-50 dark:bg-rose-950/40' },
};

export const NotificationItem: React.FC<{
  notification: AppNotification;
  onOpen?: (notification: AppNotification) => void;
}> = ({ notification, onOpen }) => {
  const style = KIND_STYLE[notification.kind] ?? { ring: 'ring-slate-200 dark:ring-slate-800', bg: 'bg-slate-50 dark:bg-slate-800/50' };
  const unread = !notification.readAt;
  return (
    <button
      type="button"
      onClick={() => onOpen?.(notification)}
      className={`w-full rounded-xl p-3 text-left ring-1 transition hover:ring-2 ${style.ring} ${style.bg} ${
        unread ? 'font-semibold' : ''
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span aria-hidden className="text-lg leading-none">
          {notification.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{notification.title}</p>
            {unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Non lue" />}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{notification.body}</p>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{timeAgo(notification.createdAt)}</span>
            {notification.action && (
              <span className="inline-flex items-center gap-0.5 font-semibold text-blue-700 dark:text-blue-300">
                {notification.action.label}
                <ChevronRight className="h-3 w-3" />
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
};

export const NotificationList: React.FC<{
  audience: Audience;
  emptyText?: string;
  compact?: boolean;
  kinds?: string[];
  onNavigate?: (screen: ScreenId) => void;
}> = ({ audience, emptyText, compact, kinds, onNavigate }) => {
  const { myNotifications, ownerNotifications, markNotificationRead, navigate } = useApp();
  const all = audience === 'owner' ? ownerNotifications : myNotifications;
  const items = kinds && kinds.length > 0 ? all.filter((n) => kinds.includes(n.kind)) : all;

  const open = (notification: AppNotification) => {
    markNotificationRead(notification.id);
    if (notification.action?.screen) {
      const target = notification.action.screen as ScreenId;
      if (onNavigate) onNavigate(target);
      else navigate(target);
    }
  };

  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {emptyText ??
          (audience === 'owner'
            ? 'Aucune alerte pour le moment : les inscriptions et les paiements Premium apparaîtront ici.'
            : 'Aucun rappel pour le moment. Termine une session pour lancer ta série !')}
      </p>
    );
  }

  const limited = compact ? items.slice(0, 6) : items;

  return (
    <div className="space-y-2">
      {limited.map((notification) => (
        <NotificationItem key={notification.id} notification={notification} onOpen={open} />
      ))}
      {compact && items.length > limited.length && (
        <p className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          + {items.length - limited.length} autre(s) notification(s)
        </p>
      )}
    </div>
  );
};

/** Cloche du bandeau supérieur, avec panneau déroulant et compteurs. */
export const NotificationBell: React.FC = () => {
  const {
    isOwner,
    myUnreadNotificationCount,
    ownerUnreadNotificationCount,
    myNotifications,
    ownerNotifications,
    markAllNotificationsRead,
    clearNotifications,
    notificationPermission,
    requestNotificationPermission,
    navigate,
    state,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<Audience>('user');
  const panelRef = useRef<HTMLDivElement | null>(null);

  const effectiveAudience: Audience = audience === 'owner' && isOwner ? 'owner' : 'user';
  const totalUnread = myUnreadNotificationCount + (isOwner ? ownerUnreadNotificationCount : 0);

  const streakDays = useMemo(() => {
    // Le contexte expose le compteur historique ; la série calculée est dans les notifications.
    const win = myNotifications.find((n) => n.kind === 'streak-win');
    const risk = myNotifications.find((n) => n.kind === 'streak-risk');
    const match = (win?.title ?? risk?.title ?? '').match(/(\d+)/);
    return match ? Number(match[1]) : state.streakDays;
  }, [myNotifications, state.streakDays]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        aria-label={`Notifications${totalUnread > 0 ? ` (${totalUnread} non lues)` : ''}`}
        title="Notifications : série de travail et alertes"
        data-testid="notification-bell"
      >
        {totalUnread > 0 ? <BellRing className="h-4 w-4 text-blue-600 dark:text-blue-300" /> : <Bell className="h-4 w-4" />}
        {totalUnread > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[92vw] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:w-[26rem]"
          role="dialog"
          aria-label="Centre de notifications"
          data-testid="notification-panel"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">Notifications</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer les notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            <span>Série actuelle : {streakDays} jour{streakDays > 1 ? 's' : ''}</span>
          </div>

          {isOwner && (
            <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setAudience('user')}
                className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  effectiveAudience === 'user'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Ma série{myUnreadNotificationCount > 0 ? ` (${myUnreadNotificationCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setAudience('owner')}
                className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  effectiveAudience === 'owner'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Propriétaire{ownerUnreadNotificationCount > 0 ? ` (${ownerUnreadNotificationCount})` : ''}
              </button>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto pr-1">
            <NotificationList
              audience={effectiveAudience}
              onNavigate={(screen) => {
                navigate(screen);
                setOpen(false);
              }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 dark:border-slate-700">
            <button
              type="button"
              onClick={() => markAllNotificationsRead(effectiveAudience)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Tout lu
            </button>
            <button
              type="button"
              onClick={() => clearNotifications(effectiveAudience)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" /> Effacer
            </button>
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={() => void requestNotificationPermission()}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2 py-1 text-[11px] font-bold text-white hover:bg-blue-800"
              >
                <Bell className="h-3.5 w-3.5" /> Activer sur l’appareil
              </button>
            )}
            {notificationPermission === 'granted' && (
              <span className="ml-auto text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Rappels système activés
              </span>
            )}
            {notificationPermission === 'denied' && (
              <span className="ml-auto text-[11px] font-bold text-amber-700 dark:text-amber-300">
                Notifications bloquées par le navigateur
              </span>
            )}
            {notificationPermission === 'unsupported' && (
              <span className="ml-auto text-[11px] text-slate-500">Notifications système indisponibles</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
