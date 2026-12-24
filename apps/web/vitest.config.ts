import react from '@vitejs/plugin-react';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import { sharedTest } from '../../vitest.shared.ts';

/** Next turns an imported picture into its address and size. The size does not matter to the tests. */
const pictures: Plugin = {
  name: 'pictures-as-next-imports-them',
  enforce: 'pre',
  load: (id) =>
    /\.(?:webp|jpg)$/u.test(id)
      ? `export default ${JSON.stringify({ src: `/${basename(id)}`, width: 200, height: 100 })}`
      : undefined,
};

const shared = sharedTest({
  // Many tests sign somebody up first, and a password is slow to hash on purpose.
  testTimeout: 20_000,
  setupFiles: ['tests/setup.ts'],
  // Makes the databases that tests of the API run on.
  globalSetup: [fileURLToPath(import.meta.resolve('@rodnapamet/db/testing/server'))],
});

export default defineConfig({
  plugins: [react(), pictures],
  resolve: {
    // Next writes this module itself, from the names of the folders.
    alias: { 'next/root-params': fileURLToPath(new URL('tests/root-params.ts', import.meta.url)) },
  },
  test: {
    ...shared,
    coverage: {
      ...shared.coverage,
      provider: 'istanbul',
      include: [
        'cache-handler.ts',
        'instrumentation.ts',
        'proxy.ts',
        'app/**/*.{ts,tsx}',
        'src/**/*.{ts,tsx}',
      ],
    },
    // Vite must see the imports inside this package, to give it our settings.
    server: { deps: { inline: ['next-intl'] } },
  },
});
