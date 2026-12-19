export const loadAuthenticatedApp = () => import('./AuthenticatedApp');
export const loadShareStatementPage = () => import('./pages/ShareStatementPage');
export const loadDashboardPage = () => import('./pages/DashboardPage');
export const loadLoansPage = () => import('./pages/LoansPage');
export const loadExpensesPage = () => import('./pages/ExpensesPage');
export const loadBudgetsPage = () => import('./pages/BudgetsPage');
export const loadSavingsPage = () => import('./pages/SavingsPage');
export const loadTransactionsPage = () => import('./pages/TransactionsPage');
export const loadImportTransactionsPage = () => import('./pages/import/ImportTransactionsPage');
export const loadSettingsPage = () => import('./pages/SettingsPage');

export async function prefetchRouteChunks(): Promise<void> {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        const onControllerChange = () => resolve();
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, { once: true });
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          resolve();
        }
      });
    }
  }

  const results = await Promise.allSettled([
    loadAuthenticatedApp(),
    loadShareStatementPage(),
    loadDashboardPage(),
    loadLoansPage(),
    loadExpensesPage(),
    loadBudgetsPage(),
    loadSavingsPage(),
    loadTransactionsPage(),
    loadImportTransactionsPage().then((module) => module.preloadImportWorker()),
    loadSettingsPage(),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.warn('Could not prefetch a route chunk; it will load when visited.', result.reason);
    }
  }
}
