import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.shared.ts';

export default defineConfig({
  test: sharedTest({
    // Many tests sign somebody up first, and a password is slow to hash on purpose.
    testTimeout: 20_000,
    globalSetup: [
      './tests/setup/storage.ts',
      fileURLToPath(import.meta.resolve('@rodnapamet/db/testing/server')),
    ],
  }),
});
