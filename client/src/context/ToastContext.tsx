import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useLanguage } from './LanguageContext';

type ToastTone = 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}
type Notify = (message: string, tone?: ToastTone) => void;

const Ctx = createContext<Notify>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const { t: translate } = useLanguage();

  const notify = useCallback<Notify>((message, tone = 'success') => {
    const id = nextId.current++;
    setItems((list) => [...list, { id, message, tone }]);
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3000);
  }, []);

  return (
    <Ctx.Provider value={notify}>
      {children}
      <div
        className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] left-4 right-4 z-[70] flex flex-col gap-2 sm:bottom-4 sm:left-auto sm:max-w-sm"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-md border border-neutral-200 bg-white px-3.5 py-2.5 text-sm shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
          >
            {t.tone === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-500" />
            ) : (
              <XCircle size={16} className="text-red-500" />
            )}
            <span className="min-w-0 break-words">{translate(t.message)}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
