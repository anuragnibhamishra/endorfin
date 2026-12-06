import {
  ArrowLeftRight,
  Gauge,
  HandCoins,
  Landmark,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type Route =
  'dashboard' | 'lent' | 'borrowed' | 'expenses' | 'budgets' | 'savings' | 'transactions' | 'settings';

export const NAV: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'lent', label: 'Money Lent', icon: HandCoins },
  { route: 'borrowed', label: 'Money Borrowed', icon: Landmark },
  { route: 'expenses', label: 'Expenses', icon: Receipt },
  { route: 'budgets', label: 'Budgets', icon: Gauge },
  { route: 'savings', label: 'Savings', icon: PiggyBank },
  { route: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { route: 'settings', label: 'Settings', icon: Settings },
];
