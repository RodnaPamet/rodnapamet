import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

/** What only the nightly run measures, because it takes long and varies. docs/ci.md explains it. */
export default defineConfig({
  ...base,
  testMatch: '*.night.ts',
  // Two pages at once would share the computer, and the measurement would be of that.
  workers: 1,
  timeout: 90_000,
  // Here everything moves as it does for visitors.
  use: { ...base.use, contextOptions: {} },
  projects: [{ name: 'phone', use: devices['Pixel 7'] }],
});
