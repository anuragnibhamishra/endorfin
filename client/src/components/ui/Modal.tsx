import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLanguage } from '../../context/LanguageContext';

const stack: object[] = [];

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  compact?: boolean;
}

const sizes = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' };

export function Modal({ title, onClose, children, size = 'md', compact = false }: ModalProps) {
  const { t } = useLanguage();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Escape closes only the top-most dialog when several are stacked.
  useEffect(() => {
    const token = {};
    stack.push(token);
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflowY = document.documentElement.style.overflowY;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflowY = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === token) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stack.splice(stack.indexOf(token), 1);
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflowY = previousRootOverflowY;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex overflow-y-auto bg-black/60',
        compact
          ? 'items-center justify-center p-4'
          : 'items-stretch justify-center p-0 sm:items-center sm:p-4 sm:py-12',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'flex w-full flex-col border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900',
          compact
            ? 'h-auto max-h-[calc(100dvh-2rem)] max-w-sm rounded-lg sm:h-auto'
            : 'h-[100dvh] max-h-[100dvh] rounded-none sm:h-auto sm:max-h-[calc(100dvh-6rem)] sm:rounded-lg',
          sizes[size],
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800 sm:px-5">
          <h2 className="min-w-0 break-words text-base font-semibold">{t(title)}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            title={t('Close')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 sm:h-8 sm:w-8"
          >
            <X size={18} />
          </button>
        </div>
        <div
          className={cn(
            'min-h-0 overflow-y-auto',
            compact ? 'p-4 sm:p-5' : 'flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5',
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
