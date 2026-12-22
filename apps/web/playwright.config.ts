import { defineConfig, devices } from '@playwright/test';
import { SERVER_SETTINGS } from '@rodnapamet/core/testing';

const PORT = '3100';
const SITE = `http://127.0.0.1:${PORT}`;

/** Tests in real browsers, of the site as "pnpm build" made it. docs/browser-tests.md explains them. */
export default defineConfig({
  testDir: 'browser',
  testMatch: '*.test.ts',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  snapshotPathTemplate: 'browser/golden/{arg}-{projectName}{ext}',
  updateSnapshots: 'none',
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.001, // Rule R11 of the roadmap.
      maxDiffPixels: 50, // On a long page the rule alone would miss a word.
      stylePath: 'browser/still.css',
    },
  },
  use: { baseURL: SITE, contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'chromium-wide', use: devices['Desktop Chrome'] },
    { name: 'chromium-phone', use: devices['Pixel 7'] },
    // What a page downloads is counted once for all browsers.
    { name: 'webkit-wide', use: devices['Desktop Safari'], testIgnore: 'budget.test.ts' },
    { name: 'webkit-phone', use: devices['iPhone 15'], testIgnore: 'budget.test.ts' },
  ],
  webServer: {
    command: 'pnpm start',
    url: `${SITE}/api/v1/health`,
    // Next would answer only under this name, and in a container that is the container's own.
    env: { ...SERVER_SETTINGS, PORT, HOSTNAME: '0.0.0.0' },
  },
});
