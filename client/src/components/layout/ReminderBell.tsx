import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { createReminderRepository } from '../../repositories';
import { formatDate, formatINR } from '../../lib/format';
import { cn } from '../../lib/cn';

const REMINDERS_QUERY_KEY = ['reminders'] as const;
const reminderRepository = createReminderRepository();

export function ReminderBell({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 16, top: 64 });
  const query = useQuery({
    queryKey: REMINDERS_QUERY_KEY,
    queryFn: () => reminderRepository.list(),
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: (id: string) => reminderRepository.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: REMINDERS_QUERY_KEY }),
  });
  const markAllRead = useMutation({
    mutationFn: () => reminderRepository.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: REMINDERS_QUERY_KEY }),
  });
  const unreadCount = query.data?.unreadCount ?? 0;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function togglePanel() {
    if (!open && triggerRef.current) {
      const bounds = triggerRef.current.getBoundingClientRect();
      const panelWidth = Math.min(320, window.innerWidth - 32);
      setPosition({
        left: Math.max(16, Math.min(bounds.left, window.innerWidth - panelWidth - 16)),
        top: Math.max(16, Math.min(bounds.bottom + 8, window.innerHeight - 360)),
      });
    }
    setOpen((value) => !value);
  }

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={togglePanel}
        aria-label={`${t('Notifications')} (${unreadCount})`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={t('Notifications')}
        className={cn(
          'relative flex h-11 w-full shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 lg:h-9',
          collapsed && 'lg:justify-center lg:px-0',
        )}
      >
        <Bell size={18} aria-hidden="true" />
        <span className={cn('truncate', collapsed && 'lg:hidden')}>{t('Notifications')}</span>
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-pink-600 px-1 text-[10px] font-semibold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          ref={panelRef}
          role="dialog"
          aria-label={t('Notifications')}
          className="fixed z-[60] max-h-[min(24rem,calc(100dvh-2rem))] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-3 shadow-xl dark:border-neutral-700 dark:bg-neutral-900"
          style={{ left: position.left, top: position.top }}
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">{t('Notifications')}</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-pink-700 hover:bg-pink-50 disabled:opacity-50 dark:text-pink-400 dark:hover:bg-pink-500/10"
              >
                <CheckCheck size={14} aria-hidden="true" />
                {t('Mark all read')}
              </button>
            )}
          </div>
          {query.isPending ? (
            <p role="status" className="py-5 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t('Loading notifications…')}
            </p>
          ) : query.error ? (
            <p role="alert" className="py-3 text-sm text-red-600 dark:text-red-400">
              {t(query.error.message)}
            </p>
          ) : query.data.items.length === 0 ? (
            <p className="py-5 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t('No notifications yet')}
            </p>
          ) : (
            <ul className="space-y-2">
              {query.data.items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-start gap-2 rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800',
                    !item.readAt && 'bg-pink-50/70 dark:bg-pink-500/5',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {t(item.type === 'principal' ? 'Principal due' : 'Interest due')} · {item.person}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {formatDate(item.dueDate)} · {formatINR(Number(item.amountPaise))}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {item.leadDays === 0
                        ? t('Due today')
                        : t('{days} days before').replace('{days}', String(item.leadDays))}
                    </p>
                  </div>
                  {!item.readAt && (
                    <button
                      type="button"
                      onClick={() => markRead.mutate(item.id)}
                      disabled={markRead.isPending}
                      aria-label={t('Mark as read')}
                      title={t('Mark as read')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 disabled:opacity-50 dark:hover:bg-neutral-800"
                    >
                      <Check size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
