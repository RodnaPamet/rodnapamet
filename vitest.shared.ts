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
