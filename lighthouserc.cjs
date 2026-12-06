module.exports = {
  ci: {
    collect: {
      url: ['http://127.0.0.1:4174/login'],
      startServerCommand: 'node scripts/start-test-stack.mjs',
      startServerReadyPattern: 'E2E stack ready',
      startServerReadyTimeout: 90_000,
      chromePath: require('playwright').chromium.executablePath(),
      numberOfRuns: 3,
      settings: {
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        ...(process.env.CI ? { chromeFlags: '--no-sandbox --disable-dev-shm-usage' } : {}),
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 0.9 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:seo': ['error', { minScore: 0.9 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: '.lighthouseci',
    },
  },
};
