import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { useLanguage } from '../../context/LanguageContext';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  icon?: ReactNode;
}

const base =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<Variant, string> = {
  primary: 'bg-pink-600 text-white hover:bg-pink-700',
  secondary:
    'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800',
  ghost: 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const { t } = useLanguage();
  return (
    <button
      type={type}
      className={cn(
        base,
        variants[variant],
        size === 'sm' ? 'h-10 px-2.5 text-xs sm:h-8' : 'h-10 px-3.5 text-sm sm:h-9',
        className,
      )}
      {...rest}
    >
      {icon}
      {typeof children === 'string' ? t(children) : children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  danger?: boolean;
}

export function IconButton({ label, danger, className, children, ...rest }: IconButtonProps) {
  const { t } = useLanguage();
  const translatedLabel = t(label);
  return (
    <button
      type="button"
      aria-label={translatedLabel}
      title={translatedLabel}
      className={cn(
        'inline-flex h-10 w-10 items-center justify-center rounded-md text-neutral-500 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 sm:h-8 sm:w-8',
        danger
          ? 'hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400'
          : 'hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
