import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.shared.ts';

/** The leak crawler. It asks the site that "pnpm build" has made, so it is not one of the usual tests. */
export default defineConfig({
  test: sharedTest({
    include: ['tests/leaks/*.crawl.ts'],
    globalSetup: [fileURLToPath(import.meta.resolve('@rodnapamet/db/testing/server'))],
    // It asks more than a thousand questions.
    testTimeout: 10 * 60_000,
    coverage: { enabled: false },
  }),
});
