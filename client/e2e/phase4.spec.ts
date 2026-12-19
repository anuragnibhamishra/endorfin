import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';

async function chooseEnglish(page: Page) {
  const prompt = page.getByRole('dialog', { name: 'Choose your language' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: 'English', exact: true }).click();
  await expect(prompt).toHaveCount(0);
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function register(page: Page) {
  const email = `e2e-${randomUUID()}@endorfin.test`;
  await page.goto('/register');
  await chooseEnglish(page);
  await page.getByLabel('Display name').fill('Playwright User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('Playwright-Password-2026');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  return email;
}

async function useDemoAccount(page: Page) {
  await page.goto('/login');
  await chooseEnglish(page);
  await page.getByRole('button', { name: 'Try demo' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

async function getAppData(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/v1/app-data');
    if (!response.ok) throw new Error(`Could not load app data (${response.status}).`);
    return response.json();
  });
}

test('serves legal drafts and a branded not-found page without authentication', async ({ page }) => {
  await page.goto('/login');
  await chooseEnglish(page);
  await expect(page.getByRole('link', { name: 'Privacy Policy', exact: true })).toHaveAttribute(
    'href',
    '/privacy-policy',
  );
  await expect(page.getByRole('link', { name: 'Terms of Service', exact: true })).toHaveAttribute(
    'href',
    '/terms-of-service',
  );

  await page.goto('/privacy-policy');
  await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
  await expect(page.getByText('Draft — requires legal review')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Terms of Service', exact: true })).toHaveAttribute(
    'href',
    '/terms-of-service',
  );

  await page.goto('/terms-of-service');
  await expect(page.getByRole('heading', { name: 'Terms of Service', exact: true })).toBeVisible();
  await expect(page.getByText('Draft — requires legal review')).toBeVisible();

  await page.goto('/a-page-that-does-not-exist');

  await expect(page.getByRole('heading', { name: 'Oops! Page not Found' })).toBeVisible();

  const dashboardButton = page.getByRole('button', {
    name: 'Go to Sign In',
  });

  await expect(dashboardButton).toBeVisible();

  await dashboardButton.click();

  await expect(page).toHaveURL(/\/login$/);
});

test('scrambles only routed page content for in-app links and browser history', async ({ page }) => {
  await page.goto('/privacy-policy');
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(0);

  await page.getByRole('link', { name: 'Terms of Service', exact: true }).click();
  await expect(page).toHaveURL(/\/terms-of-service$/);
  await expect(page.getByRole('heading', { name: 'Terms of Service', exact: true })).toBeVisible();
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const source = document.querySelector('.route-scramble-content');
        const overlay = document.querySelector('.route-scramble-overlay-active');
        const actualHeading = source?.querySelector('h1')?.textContent?.trim();
        const scrambledHeading = overlay?.querySelector('h1')?.textContent?.trim();
        return actualHeading === 'Terms of Service' && !!scrambledHeading && scrambledHeading !== actualHeading;
      }),
    )
    .toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(/\/privacy-policy$/);
  await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(1);

  await page.goForward();
  await expect(page).toHaveURL(/\/terms-of-service$/);
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(1);
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(0, { timeout: 2_000 });
});

test('skips the page text scramble when reduced motion is enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/privacy-policy');
  await page.getByRole('link', { name: 'Terms of Service', exact: true }).click();

  await expect(page).toHaveURL(/\/terms-of-service$/);
  await expect(page.getByRole('heading', { name: 'Terms of Service', exact: true })).toBeVisible();
  await expect(page.locator('.route-scramble-overlay-active')).toHaveCount(0);
});

test('keeps the branded session loader visible until authentication resolves', async ({ page }) => {
  let releaseAuthRequest!: () => void;
  const authRequestHold = new Promise<void>((resolve) => {
    releaseAuthRequest = resolve;
  });
  await page.route('**/api/v1/auth/me', async (route) => {
    await authRequestHold;
    await route.fulfill({ status: 401, body: '' });
  });

  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  const loader = page.getByRole('status', { name: 'Checking your session…' });
  await expect(loader).toBeVisible();
  await expect(page.locator('.animate-spin')).toBeVisible();

  releaseAuthRequest();
  await expect(loader).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Choose your language' })).toBeVisible();
});

test('reveals both themes from the actual toggle click point', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('endorfin:theme', 'light');
    localStorage.setItem('endorfin:language', 'en');
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    };
    const startViewTransition = viewTransitionDocument.startViewTransition;
    if (!startViewTransition) return;

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: (update: () => void) => {
        const rootStyle = document.documentElement.style;
        (window as Window & { __themeRevealOrigin?: string[] }).__themeRevealOrigin = [
          rootStyle.getPropertyValue('--theme-transition-x'),
          rootStyle.getPropertyValue('--theme-transition-y'),
          rootStyle.getPropertyValue('--theme-transition-radius'),
        ];
        return startViewTransition.call(viewTransitionDocument, update);
      },
    });
  });
  await page.goto('/login');

  async function clickAtAndExpectTheme(toggleName: string, dark: boolean) {
    const toggle = page.getByRole('button', { name: toggleName });
    const position = { x: 9, y: 11 };
    await page.evaluate(() => {
      const target = document.querySelector<HTMLButtonElement>(
        'button[aria-label="Switch to dark mode"], button[aria-label="Switch to light mode"]',
      );
      if (!target) throw new Error('The theme toggle is unavailable.');
      target.addEventListener(
        'click',
        (event) => {
          (window as Window & { __themeClickPoint?: number[] }).__themeClickPoint = [event.clientX, event.clientY];
        },
        { once: true },
      );
    });
    await toggle.click({ position });
    if (dark) await expect(page.locator('html')).toHaveClass(/dark/);
    else await expect(page.locator('html')).not.toHaveClass(/dark/);

    await expect
      .poll(() =>
        page.evaluate(() => {
          const reveal = (window as Window & { __themeRevealOrigin?: string[] }).__themeRevealOrigin;
          const click = (window as Window & { __themeClickPoint?: number[] }).__themeClickPoint;
          if (!reveal || !click) return null;
          return reveal.slice(0, 2).map((value, index) => value === `${click[index]}px`);
        }),
      )
      .toEqual([true, true]);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--theme-transition-x')))
      .toBe('');
  }

  await clickAtAndExpectTheme('Switch to dark mode', true);
  await clickAtAndExpectTheme('Switch to light mode', false);
});

test('signs up and logs in using the existing session authentication', async ({ page }) => {
  const email = await register(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('Playwright-Password-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('records a loan and a repayment', async ({ page }) => {
  await register(page);
  await page.getByRole('link', { name: 'Money Lent' }).click();
  await page.getByRole('button', { name: 'Lend money' }).first().click();
  await page.getByLabel('Lent to').fill('E2E Borrower');
  await page.getByLabel('Principal (₹)').fill('2500');
  await chooseOption(page, 'Interest', 'No interest');
  await page.getByRole('button', { name: 'Add loan' }).click();
  await expect(page.getByRole('button', { name: 'E2E Borrower' })).toBeVisible();

  const row = page.getByRole('row').filter({ hasText: 'E2E Borrower' });
  await row.getByRole('button', { name: 'Record payment received' }).click();
  await page.getByLabel('Amount (₹)').fill('500');
  await page.getByRole('button', { name: 'Save payment' }).click();

  await expect
    .poll(async () => {
      const data = await getAppData(page);
      return { loans: data.loans.length, payments: data.payments.length };
    })
    .toEqual({ loans: 1, payments: 1 });
});

test('creates a budget and shows its over-budget state', async ({ page }) => {
  await register(page);
  await page.getByRole('link', { name: 'Expenses' }).click();
  await page.getByRole('button', { name: 'Add expense' }).first().click();
  await page.getByLabel('Amount (₹)').fill('20');
  await chooseOption(page, 'Category', 'Food');
  await page.getByLabel('Description (optional)').fill('E2E over-budget expense');
  await page.getByRole('button', { name: 'Add expense' }).last().click();

  await page.getByRole('link', { name: 'Budgets' }).click();
  await page.getByRole('button', { name: 'Add budget' }).first().click();
  await chooseOption(page, 'Category', 'Food');
  await page.getByLabel('Monthly limit (₹)').fill('10');
  await page.getByRole('button', { name: 'Add budget' }).last().click();
  await expect(page.getByText('Over budget', { exact: true })).toBeVisible();
});

test('creates a fresh seeded demo account', async ({ page }) => {
  await useDemoAccount(page);

  await expect
    .poll(async () => {
      const data = await getAppData(page);
      return { loans: data.loans.length, expenses: data.expenses.length, budgets: data.budgets.length };
    })
    .toEqual({ loans: 1, expenses: 2, budgets: 1 });
});

test('loads and navigates the dashboard without showing the error boundary on a cold cache', async ({ page }) => {
  test.setTimeout(90_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 250,
    downloadThroughput: (500 * 1024) / 8,
    uploadThroughput: (250 * 1024) / 8,
    connectionType: 'cellular3g',
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, '__endorfinErrorBoundaryShown', { value: false, writable: true });
    const observer = new MutationObserver(() => {
      if (document.querySelector('main[role="alert"] h1')?.textContent?.trim() === 'Something went wrong') {
        (window as Window & { __endorfinErrorBoundaryShown: boolean }).__endorfinErrorBoundaryShown = true;
      }
    });
    observer.observe(document, { childList: true, characterData: true, subtree: true });
  });

  async function expectErrorBoundaryNeverAppeared() {
    await expect(page.getByRole('heading', { name: 'Something went wrong', exact: true })).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as Window & { __endorfinErrorBoundaryShown: boolean }).__endorfinErrorBoundaryShown,
      ),
    ).toBe(false);
  }

  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await chooseEnglish(page);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expectErrorBoundaryNeverAppeared();

  await page.getByRole('button', { name: 'Try demo' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 30_000 });
  await expectErrorBoundaryNeverAppeared();

  await page.getByRole('link', { name: 'Expenses' }).click();
  await expect(page.getByRole('heading', { name: 'Expenses', exact: true })).toBeVisible();
  await expectErrorBoundaryNeverAppeared();
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expectErrorBoundaryNeverAppeared();
});

test('queues an expense offline and syncs it after reconnecting', async ({ page, context }) => {
  await register(page);
  await page.getByRole('link', { name: 'Expenses' }).click();
  await expect(page.getByRole('heading', { name: 'Expenses', exact: true })).toBeVisible();
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await page.getByRole('button', { name: 'Add expense' }).first().click();
  await page.getByLabel('Amount (₹)').fill('12.50');
  await page.getByLabel('Description (optional)').fill('Offline then synced');
  await page.getByRole('button', { name: 'Add expense' }).last().click();

  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage)
          .filter((key) => key.startsWith('endorfin:outbox:v1:'))
          .some((key) => JSON.parse(localStorage.getItem(key) ?? '[]').length === 1),
      ),
    )
    .toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await context.setOffline(false);
  await expect(page.getByRole('cell', { name: 'Offline then synced' })).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('endorfin:outbox:v1:'))))
    .toBe(false);
});

test('prefetches route chunks for offline navigation and handles an uncached page', async ({ page, context }) => {
  await page.goto('/login');
  await chooseEnglish(page);
  await page.getByRole('button', { name: 'Try demo' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open('endorfin-v1');
        const paths = (await cache.keys()).map((request) => new URL(request.url).pathname);
        return [
          'DashboardPage',
          'LoansPage',
          'ExpensesPage',
          'BudgetsPage',
          'SavingsPage',
          'TransactionsPage',
          'SettingsPage',
          'ShareStatementPage',
        ].every((name) => paths.some((path) => path.includes(`/${name}-`)));
      }),
    )
    .toBe(true);

  const offlinePage = await context.newPage();
  await offlinePage.addInitScript(() => {
    Object.defineProperty(window, 'requestIdleCallback', { value: () => 0 });
  });
  await offlinePage.goto('/dashboard');
  await expect(offlinePage.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await offlinePage.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await offlinePage.evaluate(async () => {
    const cache = await caches.open('endorfin-v1');
    const settingsChunk = (await cache.keys()).find((request) =>
      new URL(request.url).pathname.includes('/SettingsPage-'),
    );
    if (!settingsChunk || !(await cache.delete(settingsChunk))) {
      throw new Error('Could not remove the settings chunk from the service worker cache.');
    }
  });

  await context.setOffline(true);
  await expect.poll(() => offlinePage.evaluate(() => navigator.onLine)).toBe(false);
  await offlinePage.getByRole('link', { name: 'Expenses' }).click();
  await expect(offlinePage.getByRole('heading', { name: 'Expenses', exact: true })).toBeVisible();
  await offlinePage.getByRole('link', { name: 'Settings' }).click();
  await expect(
    offlinePage.getByRole('alert').getByText("This page isn't available offline yet, reconnect to open it"),
  ).toBeVisible();
});

test('provides an installable PWA shell and passes serious/critical axe checks', async ({ page }) => {
  await page.goto('/login');
  await chooseEnglish(page);

  const manifestLink = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestLink).toBeTruthy();
  const manifest = await page.evaluate(async (href) => {
    const response = await fetch(href!);
    if (!response.ok) throw new Error('The PWA manifest is unavailable.');
    return response.json();
  }, manifestLink);
  expect(manifest.name).toBe('EndorFin');
  expect(manifest.display).toBe('standalone');
  expect(new URL(manifest.start_url, page.url()).origin).toBe(new URL(page.url()).origin);
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '192x192')).toBe(true);
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '512x512')).toBe(true);
  const iconChecks = await page.evaluate(async (icons) => {
    return Promise.all(
      icons.map(async (icon: { src: string }) => {
        const response = await fetch(new URL(icon.src, location.origin));
        return response.ok && response.headers.get('content-type')?.includes('image/png');
      }),
    );
  }, manifest.icons);
  expect(iconChecks.every(Boolean)).toBe(true);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  expect(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active))).toBe(
    true,
  );

  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    accessibility.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact ?? '')),
  ).toEqual([]);
});

test('parses, reviews, imports, and undoes synthetic CSV rows without uploading the file', async ({ page }) => {
  const importRequests: string[] = [];
  const appContent = page.locator('.route-scramble-content:not(.route-scramble-snapshot)');
  let undoRequested = false;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/imports') && request.method() === 'POST') {
      importRequests.push(request.postData() ?? '');
    }
    if (request.url().includes('/api/v1/imports/') && request.url().endsWith('/undo')) {
      undoRequested = true;
    }
  });

  await register(page);
  await page.getByRole('link', { name: 'Transactions' }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const fileInput = page.getByLabel('Choose a CSV, TSV, or text file');
  await expect(fileInput).toHaveCount(1);
  await fileInput.setInputFiles({
    name: 'synthetic-bank-statement.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Date,Description,Amount,Dr/Cr,Category,Payment method,Reference,Unused account note',
        '14/03/2026,Synthetic import purchase,1250.00,Dr,Food,UPI,SYNTH-001,DO-NOT-SEND',
        '15/03/2026,Synthetic import income,25000.00,Cr,,Bank transfer,SYNTH-002,DO-NOT-SEND',
        '',
      ].join('\r\n'),
    ),
  });

  await expect(appContent.getByText('Synthetic import purchase')).toBeVisible();
  await page.getByRole('button', { name: 'Map columns' }).click();
  await expect(page.getByRole('heading', { name: 'Map statement columns' })).toBeVisible();
  await page.getByRole('button', { name: 'Review rows' }).click();
  await expect(page.getByRole('table', { name: 'Imported transactions' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description for row 1' })).toHaveValue('Synthetic import purchase');
  await expect(page.getByRole('button', { name: 'Import 2 selected' })).toBeEnabled();

  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    accessibility.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact ?? '')),
  ).toEqual([]);

  const firstRow = page.getByRole('checkbox', { name: 'Include row 1' });
  await firstRow.focus();
  await page.keyboard.press('Space');
  await expect(appContent.getByText('Selected rows').locator('..')).toContainText('1');
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Import 2 selected' })).toBeEnabled();
  await page.getByRole('button', { name: 'Import 2 selected' }).click();
  await page
    .getByRole('dialog', { name: 'Confirm transaction import' })
    .getByRole('button', { name: 'Import selected rows' })
    .click();

  await expect(page.getByRole('heading', { name: 'Import complete', exact: true, level: 1 })).toBeVisible();
  await expect(appContent.getByText('2 imported · 0 skipped')).toBeVisible();
  expect(importRequests).toHaveLength(1);
  expect(importRequests[0]).not.toContain('Date,Description');
  expect(importRequests[0]).not.toContain('DO-NOT-SEND');
  expect(JSON.parse(importRequests[0]).rows).toHaveLength(2);

  await page.getByRole('button', { name: 'Undo this import' }).click();
  await page.getByRole('dialog', { name: 'Undo this import?' }).getByRole('button', { name: 'Undo import' }).click();
  await expect(page.getByRole('button', { name: 'Import undone' })).toBeDisabled();
  expect(undoRequested).toBe(true);
  await expect
    .poll(async () => {
      const data = await getAppData(page);
      return { expenses: data.expenses.length, incomes: data.incomes.length };
    })
    .toEqual({ expenses: 0, incomes: 0 });
});

test('keeps statement preview available offline and never queues CSV imports', async ({ page, context }) => {
  const appContent = page.locator('.route-scramble-content:not(.route-scramble-snapshot)');
  await useDemoAccount(page);
  await page.getByRole('link', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);

  const fileInput = page.getByLabel('Choose a CSV, TSV, or text file');
  await expect(fileInput).toHaveCount(1);
  await fileInput.setInputFiles({
    name: 'synthetic-offline-statement.tsv',
    mimeType: 'text/tab-separated-values',
    buffer: Buffer.from(
      ['Date\tNarration\tWithdrawal\tDeposit', '16/03/2026\tOffline synthetic expense\t500\t'].join('\r\n'),
    ),
  });
  await expect(appContent.getByText('Offline synthetic expense')).toBeVisible();
  await page.getByRole('button', { name: 'Map columns' }).click();
  await page.getByRole('button', { name: 'Review rows' }).click();

  await expect(
    appContent.getByText(
      'You are offline. Preview and review work here, but importing requires a connection. Rows will not be queued.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import 1 selected' })).toBeDisabled();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('endorfin:outbox:v1:'))
        .flatMap((key) => JSON.parse(localStorage.getItem(key) ?? '[]')),
    ),
  ).toEqual([]);

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Import transactions' })).toBeVisible();

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions\/import$/);
  await expect(page.getByRole('heading', { name: 'Import transactions' })).toBeVisible();
});
