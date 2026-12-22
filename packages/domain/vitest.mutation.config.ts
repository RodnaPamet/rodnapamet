import { defineConfig } from 'vitest/config';

// Stryker works on a copy of this folder, from where the shared settings cannot be reached.
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
