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
  setupFiles: ['tests/setup.ts'],
  // Make the databases and the storage that tests of the API run on.
  globalSetup: ['@rodnapamet/db/testing/server', '@rodnapamet/core/testing/storage'].map((name) =>
    fileURLToPath(import.meta.resolve(name)),
  ),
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
