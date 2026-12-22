import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.shared.ts';

export default defineConfig({
  test: sharedTest({
    globalSetup: [
      './tests/setup/storage.ts',
      fileURLToPath(import.meta.resolve('@rodnapamet/db/testing/server')),
    ],
  }),
});
