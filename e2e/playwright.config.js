import { defineConfig } from '@playwright/test';
// One worker: every file starts its own server and the steps in a file share it.
export default defineConfig({
  testDir: '.', testIgnore: 'out/**', outputDir: 'out/results', workers: 1, timeout: 240_000, expect: { timeout: 8_000 },
  globalSetup: './setup.js', reporter: [['list'], ['json', { outputFile: 'out/results.json' }]],
  use: { actionTimeout: 10_000, viewport: { width: 1440, height: 900 }, locale: 'en-GB', timezoneId: 'Europe/London', screenshot: 'only-on-failure' },
});
