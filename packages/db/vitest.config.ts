import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.shared.ts';

const shared = sharedTest();

export default defineConfig({
  test: {
    ...shared,
    globalSetup: 'tests/setup/server.ts',
    coverage: {
      ...shared.coverage,
      exclude: [...(shared.coverage?.exclude ?? []), 'src/generated/**'],
    },
  },
});
