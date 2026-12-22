import { defineConfig } from 'vitest/config';

// Stryker works on a copy of this folder, from where the shared settings cannot be reached.
// Without the leak tests: they look at hundreds of families, which takes too long for every planted
// mistake, and the other tests of the same rules have to notice each mistake on their own.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], exclude: ['src/visibility/leaks.test.ts'] },
});
