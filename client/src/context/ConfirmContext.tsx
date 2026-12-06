import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { useLanguage } from './LanguageContext';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}
type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<Confirm>(() => Promise.resolve(false));

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ options: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const { t } = useLanguage();

  const confirm = useCallback<Confirm>(
    (options) => new Promise<boolean>((resolve) => setState({ options, resolve })),
    [],
  );

  const close = (answer: boolean) => {
    state?.resolve(answer);
    setState(null);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {state && (
        <Modal title={state.options.title} size="sm" compact onClose={() => close(false)}>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">{t(state.options.message)}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => close(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => close(true)} autoFocus>
              {state.options.confirmLabel ?? t('Delete')}
            </Button>
          </div>
        </Modal>
      )}
    </Ctx.Provider>
  );
}

export const useConfirm = () => useContext(Ctx);
