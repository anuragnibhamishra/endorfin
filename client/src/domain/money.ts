import type { Paise } from '../types';

export function rupeesToPaise(value: string | number): Paise {
  const rupees = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isFinite(rupees)) return Number.NaN;
  return Math.round((rupees + Number.EPSILON) * 100);
}

export function paiseToRupees(paise: Paise): number {
  return paise / 100;
}

export function roundPaise(amount: number): Paise {
  return Math.round(amount);
}

export function formatPaiseInput(paise: Paise): string {
  return (paise / 100).toFixed(2);
}
