import { defineConfig, devices } from '@playwright/test';
import { SERVER_SETTINGS } from '@rodnapamet/core/testing';
import { SITE, TEST_SITE } from './browser/servers.ts';

/** What a page downloads and which headers it brings are the same in every browser. Asked once. */
const BUDGET = 'budget.test.ts';
const HEADERS = 'headers.test.ts';

/** Only Chromium lets a test imitate a finger on a reader. */
const PASSKEYS = 'passkeys.test.ts';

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
    },
  },
  use: { baseURL: SITE.url, contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'chromium-wide', use: devices['Desktop Chrome'] },
    { name: 'chromium-phone', use: devices['Pixel 7'], testIgnore: HEADERS },
    {
      name: 'webkit-wide',
      use: devices['Desktop Safari'],
      testIgnore: [HEADERS, BUDGET, PASSKEYS],
    },
    { name: 'webkit-phone', use: devices['iPhone 15'], testIgnore: [HEADERS, BUDGET, PASSKEYS] },
  ],
  webServer: [SITE, TEST_SITE].map(({ url, env }) => ({
    command: 'pnpm start',
    url: `${url}/api/v1/health`,
    // Next would answer only under this name, and in a container that is the container's own.
    env: { ...SERVER_SETTINGS, HOSTNAME: '0.0.0.0', ...env },
  })),
});
