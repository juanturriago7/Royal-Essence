import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env['CI'],
  use: {
    baseURL: 'http://localhost:4321',
    browserName: 'chromium',
    ...(process.env['CI'] ? {} : { channel: 'chrome' }),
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
