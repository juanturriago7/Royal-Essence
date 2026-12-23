import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env['CI'],
  // A loaded machine needs more than 30 s for the first cold page loads.
  timeout: 60_000,
  workers: process.env['CI'] ? 2 : 4,
  use: {
    baseURL: 'http://localhost:4321',
    browserName: 'chromium',
    // Motion tests opt out with test.use({ contextOptions: { reducedMotion: 'no-preference' } }).
    contextOptions: { reducedMotion: 'reduce' },
    ...(process.env['CI'] ? {} : { channel: 'chrome' }),
    // With a real GTM ID configured, no test may meet the banner or load Google by chance.
    // The consent tests start from empty storage instead.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4321',
          localStorage: [{ name: 're:consentimiento', value: 'rechazado' }],
        },
      ],
    },
  },
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:4321/',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'movil', testIgnore: /sin-js/, use: { viewport: { width: 390, height: 844 } } },
    { name: 'escritorio', testIgnore: /sin-js/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'sin-js',
      testMatch: /sin-js/,
      use: { javaScriptEnabled: false, viewport: { width: 390, height: 844 } },
    },
  ],
});
