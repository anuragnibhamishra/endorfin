import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeftToLine, Moon, Sun, X } from 'lucide-react';
import { NAV } from './nav';
import type { Route } from './nav';
import { useStore } from '../../context/StoreContext';
import { cn } from '../../lib/cn';
import { useToast } from '../../context/ToastContext';
import { navigateTo } from '../../hooks/useBrowserRoute';
import type { AppRoute } from '../../hooks/useBrowserRoute';
import { useLanguage } from '../../context/LanguageContext';
import { ReminderBell } from './ReminderBell';
import { transitionThemeAtPoint } from '../../lib/themeTransition';

export function Sidebar({
  route,
  open,
  onNavigate,
  collapsed,
  onToggleCollapse,
}: {
  route: AppRoute;
  open: boolean;
  onNavigate: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const { data, actions } = useStore();
  const notify = useToast();
  const { t } = useLanguage();
  const [pendingTheme, setPendingTheme] = useState<'dark' | 'light' | null>(null);
  const dark = (pendingTheme ?? data.settings.theme) === 'dark';
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflowY = document.documentElement.style.overflowY;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflowY = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onNavigate();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflowY = previousRootOverflowY;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onNavigate]);

  const themeLabel = t(dark ? 'Switch to light mode' : 'Switch to dark mode');
  const profileName = data.settings.name.trim() || 'Guest';
  const nameParts = profileName.split(/\s+/);
  const displayName =
    nameParts.length > 1 ? `${nameParts[0]} ${nameParts[nameParts.length - 1][0].toUpperCase()}.` : nameParts[0];

  async function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    if (pendingTheme) return;
    const nextTheme = dark ? 'light' : 'dark';
    const previousTheme = dark ? 'dark' : 'light';
    const started = transitionThemeAtPoint({ x: event.clientX, y: event.clientY }, () => {
      flushSync(() => {
        setPendingTheme(nextTheme);
        document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      });
    });
    if (!started) return;

    try {
      await actions.updateSettings({ theme: nextTheme });
      setPendingTheme(null);
    } catch (error) {
      flushSync(() => {
        setPendingTheme(null);
        document.documentElement.classList.toggle('dark', previousTheme === 'dark');
      });
      notify(error instanceof Error ? error.message : 'Could not update the theme.', 'error');
    }
  }

  function navigateFromLink(event: MouseEvent<HTMLAnchorElement>, destination: Route) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateTo(destination);
    onNavigate();
  }

  return (
    <>
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onNavigate}
          aria-label={t('Close navigation')}
          title={t('Close navigation')}
        />
      )}
      <aside
        ref={sidebarRef}
        id="primary-sidebar"
        onKeyDown={(event) => {
          if (!open || event.key !== 'Tab') return;
          const items = sidebarRef.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
          if (!items?.length) return;
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-neutral-200 bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-[width,transform] duration-150 motion-reduce:transition-none dark:border-neutral-800 dark:bg-neutral-900 lg:translate-x-0',
          collapsed && 'lg:w-16',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0',
        )}
      >
        <div className={cn('flex h-14 shrink-0 items-center gap-2 px-4', collapsed && 'lg:justify-center lg:px-2')}>
          <a
            href="/dashboard"
            onClick={(event) => navigateFromLink(event, 'dashboard')}
            aria-label="EndorFin home"
            className={cn(
              'flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500',
              collapsed && 'lg:hidden',
            )}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path stroke="none" d="M0 0h24v24H0z" fill="none" />
              <path d="M18 5h-11h3a4 4 0 0 1 0 8h-3l6 6" />
              <path d="M7 9l11 0" />
            </svg>
            <span className="mt-0.5 font-semibold leading-none tracking-tight">EndorFin</span>
          </a>
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t('Expand sidebar')}
              aria-expanded="false"
              aria-controls="primary-sidebar"
              title={t('Expand sidebar')}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-md hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:hover:bg-neutral-800 lg:flex"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                <path d="M18 5h-11h3a4 4 0 0 1 0 8h-3l6 6" />
                <path d="M7 9l11 0" />
              </svg>
            </button>
          )}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onNavigate}
            aria-label={t('Close navigation')}
            title={t('Close navigation')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:hover:bg-neutral-800 lg:hidden"
          >
            <X size={18} />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t('Collapse sidebar')}
              aria-expanded="true"
              aria-controls="primary-sidebar"
              title={t('Collapse sidebar')}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 lg:inline-flex"
            >
              <ArrowLeftToLine size={18} />
            </button>
          )}
        </div>

        <nav
          className={cn('min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-2', collapsed && 'lg:px-2')}
          aria-label={t('Main')}
        >
          {NAV.map(({ route: itemRoute, label, icon: Icon }) => {
            const active = itemRoute === route || (route === 'transactions-import' && itemRoute === 'transactions');
            const translatedLabel = t(label);
            return (
              <a
                key={itemRoute}
                href={`/${itemRoute}`}
                onClick={(event) => navigateFromLink(event, itemRoute)}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? translatedLabel : undefined}
                title={collapsed ? translatedLabel : undefined}
                className={cn(
                  'flex h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 lg:h-9',
                  collapsed && 'lg:justify-center lg:px-0',
                  active
                    ? 'bg-pink-50 text-pink-700 dark:bg-pink-500/10 dark:text-pink-400'
                    : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
                )}
              >
                <Icon size={18} className="shrink-0" aria-hidden="true" />
                <span className={cn('truncate', collapsed && 'lg:hidden')}>{translatedLabel}</span>
              </a>
            );
          })}
          <ReminderBell collapsed={collapsed} />
        </nav>

        <div className={cn('shrink-0 border-t border-neutral-200 p-3 dark:border-neutral-800', collapsed && 'lg:px-0')}>
          <div className={cn('flex min-w-0 items-center gap-2.5', collapsed && 'lg:justify-center lg:gap-0')}>
            <div
              role="img"
              aria-label={profileName}
              title={displayName}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pink-600 text-sm font-semibold leading-none tracking-tighter text-white"
            >
              {profileName[0].toUpperCase()}
            </div>
            <p
              className={cn(
                'min-w-0 flex-1 truncate text-sm font-medium text-neutral-700 dark:text-neutral-200',
                collapsed && 'lg:hidden',
              )}
            >
              {displayName}
            </p>
            <button
              type="button"
              onClick={(event) => void toggleTheme(event)}
              aria-label={themeLabel}
              aria-pressed={dark}
              title={themeLabel}
              disabled={pendingTheme !== null}
              aria-busy={pendingTheme !== null}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
                collapsed && 'lg:hidden',
              )}
            >
              {dark ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
