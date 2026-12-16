import { Children, isValidElement, useEffect, useId, useRef, useState } from 'react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  KeyboardEvent,
  MouseEvent,
  ReactElement,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLanguage } from '../../context/LanguageContext';

interface FieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, error, hint, children, className }: FieldProps) {
  const { t } = useLanguage();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">
        {t(label)}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t(error)}
        </p>
      ) : (
        hint && (
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            {typeof hint === 'string' ? t(hint) : hint}
          </div>
        )
      )}
    </div>
  );
}

const control =
  'w-full rounded-md border bg-white text-base text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500 sm:text-sm';
const ok = 'border-neutral-300 focus:border-pink-500 focus:ring-pink-500 dark:border-neutral-700';
const bad = 'border-red-500 focus:border-red-500 focus:ring-red-500';

export function Input({
  invalid,
  className,
  placeholder,
  'aria-label': ariaLabel,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const { t } = useLanguage();
  return (
    <input
      className={cn(control, 'h-11 px-3 sm:h-9', invalid ? bad : ok, className)}
      aria-invalid={invalid || undefined}
      aria-label={ariaLabel ? t(ariaLabel) : undefined}
      placeholder={placeholder ? t(placeholder) : undefined}
      {...rest}
    />
  );
}

type SelectOption = ReactElement<{ value?: string; disabled?: boolean; children?: ReactNode }>;

type SelectProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'children' | 'onClick'
> & {
  value: string;
  onChange?: (value: string) => void;
  children: ReactNode;
  invalid?: boolean;
};

export function Select({
  invalid,
  className,
  children,
  value,
  onChange,
  disabled,
  id,
  'aria-label': ariaLabel,
  title,
  ...rest
}: SelectProps) {
  const { t } = useLanguage();
  const translatedAriaLabel = ariaLabel ? t(ariaLabel) : undefined;
  const generatedId = useId().replace(/:/g, '');
  const listboxId = `${generatedId}-options`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const options = Children.toArray(children).filter(
    (child): child is SelectOption => isValidElement(child) && child.type === 'option',
  );
  const optionValue = (option: SelectOption) => option.props.value ?? String(option.props.children ?? '');
  const selectedIndex = options.findIndex((option) => optionValue(option) === value);
  const enabledIndexes = options.reduce<number[]>((indexes, option, index) => {
    if (!option.props.disabled) indexes.push(index);
    return indexes;
  }, []);
  const [activeIndex, setActiveIndex] = useState(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? 0));
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open]);

  function moveActive(direction: 1 | -1) {
    const currentPosition = enabledIndexes.indexOf(activeIndex);
    const nextPosition =
      currentPosition < 0 ? 0 : (currentPosition + direction + enabledIndexes.length) % enabledIndexes.length;
    setActiveIndex(enabledIndexes[nextPosition] ?? 0);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.props.disabled) return;
    onChange?.(optionValue(option));
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? 0));
        setOpen(true);
      } else {
        moveActive(event.key === 'ArrowDown' ? 1 : -1);
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActiveIndex(enabledIndexes[0] ?? 0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActiveIndex(enabledIndexes[enabledIndexes.length - 1] ?? 0);
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Tab' && open) {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-${activeIndex}` : undefined}
        aria-label={translatedAriaLabel}
        aria-invalid={invalid || undefined}
        title={title}
        disabled={disabled}
        onClick={() => {
          setActiveIndex(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? 0));
          setOpen((currentlyOpen) => !currentlyOpen);
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          control,
          'flex h-11 w-full items-center justify-between gap-2 px-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-pink-500/30 sm:h-9',
          invalid ? bad : ok,
          'disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 disabled:opacity-70 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500',
        )}
        {...rest}
      >
        <span className="truncate">
          {typeof selected?.props.children === 'string' ? t(selected.props.children) : (selected?.props.children ?? '')}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={cn(
            'shrink-0 text-neutral-500 transition-transform duration-150 dark:text-neutral-400',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={translatedAriaLabel}
          aria-labelledby={id}
          className="select-options absolute left-0 top-[calc(100%+0.375rem)] z-50 max-h-60 w-full min-w-max overflow-y-auto rounded-lg border border-neutral-200 bg-white p-1 shadow-lg shadow-neutral-900/10 dark:border-neutral-700 dark:bg-neutral-900 dark:shadow-black/30"
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex;
            const isActive = index === activeIndex;
            return (
              <div
                key={option.key ?? `${optionValue(option)}-${index}`}
                id={`${listboxId}-${index}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.props.disabled || undefined}
                onMouseEnter={() => !option.props.disabled && setActiveIndex(index)}
                onClick={() => choose(index)}
                className={cn(
                  'flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-sm text-neutral-700 transition-colors dark:text-neutral-200',
                  isActive && 'bg-neutral-100 dark:bg-neutral-800',
                  isSelected && 'font-medium text-pink-700 dark:text-pink-400',
                  option.props.disabled && 'cursor-not-allowed text-neutral-400 opacity-60 dark:text-neutral-500',
                )}
              >
                <span className="truncate">
                  {typeof option.props.children === 'string' ? t(option.props.children) : option.props.children}
                </span>
                {isSelected && (
                  <Check size={15} aria-hidden="true" className="shrink-0 text-pink-600 dark:text-pink-400" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Textarea({
  invalid,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={cn(control, 'min-h-[72px] px-3 py-2', invalid ? bad : ok, className)} {...rest} />;
}

export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-[calc(1rem+env(safe-area-inset-bottom))] mt-4 flex flex-col-reverse gap-2 border-t border-neutral-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:border-neutral-800 dark:bg-neutral-900 sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:pt-2">
      {children}
    </div>
  );
}

/** Two or three mutually exclusive choices shown as a compact toggle. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T, event: MouseEvent<HTMLButtonElement>) => void;
  label: string;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="radiogroup"
      aria-label={t(label)}
      className="inline-flex w-full rounded-md border border-neutral-300 p-0.5 dark:border-neutral-700"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={(event) => onChange(o.value, event)}
          className={cn(
            'h-10 flex-1 rounded px-3 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 sm:h-8 sm:text-sm',
            value === o.value
              ? 'bg-pink-600 text-white'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
        >
          {t(o.label)}
        </button>
      ))}
    </div>
  );
}
