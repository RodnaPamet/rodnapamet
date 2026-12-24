import type { ViteUserConfig } from 'vitest/config';

type TestOptions = NonNullable<ViteUserConfig['test']>;

/**
 * Settings every workspace shares. Coverage uses the Istanbul provider so that branch counts mean
 * the same thing here and in the mobile app, which runs on Jest. Floors are not set here: they are
 * enforced by tooling/coverage-gate, which also counts files that no test loaded.
 */
export function sharedTest(overrides: TestOptions = {}): TestOptions {
  return {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Some tests start another program, or hash a password, which is slow on purpose. All packages are
    // tested side by side, and on a busy computer such a test has needed more than the usual 5 seconds.
    testTimeout: 20_000,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    passWithNoTests: false,
    allowOnly: false,
    coverage: {
      enabled: true,
      provider: 'istanbul',
      reporter: ['json', 'text-summary'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
    },
    ...overrides,
  };
}
