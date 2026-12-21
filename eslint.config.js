import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Which workspace may import which. This is the architecture in section 4 of the roadmap.
 * A new workspace must be added here before anything can import it.
 *
 * @type {Record<string, string[]>}
 */
export const LAYERS = {
  'packages/domain': [],
  'packages/contracts': ['domain'],
  'packages/db': ['domain', 'contracts'],
  'packages/core': ['domain', 'contracts', 'db'],
  'packages/ui': ['domain'],
  'apps/web': ['domain', 'contracts', 'db', 'core', 'ui'],
  'apps/worker': ['domain', 'contracts', 'db', 'core'],
  'apps/mobile': ['domain', 'contracts'],
  'tooling/repository': [],
  'tooling/coverage-gate': ['repository'],
  'tooling/ratchets': ['repository'],
};

/** @type {import('eslint').Linter.Config[]} */
export const layerRules = Object.entries(LAYERS).map(([workspace, allowed]) => ({
  name: `layers/${workspace}`,
  files: [`${workspace}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: `^@rodnapamet/(?!(?:${allowed.length ? allowed.join('|') : '-'})(?:/|$))`,
            message: `${workspace} may import only: ${allowed.join(', ') || 'nothing internal'}. See LAYERS in eslint.config.js.`,
          },
          {
            regex: '^(?:\\.\\./)+(?:apps|packages|tooling)/',
            message: 'Import another workspace by its package name, not by path.',
          },
        ],
      },
    ],
  },
}));

export default tseslint.config(
  {
    ignores: ['**/node_modules/', '**/coverage/', '**/.next/', '**/generated/', '**/next-env.d.ts'],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-misused-spread': 'off', // Spreading strings into code points is intended.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      'no-console': 'error',
    },
  },
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { '@next/next': nextPlugin },
    settings: { next: { rootDir: 'apps/web' } },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
    },
  },
  ...layerRules,
  {
    name: 'command-line-tools-may-print',
    files: ['tooling/*/src/cli.ts'],
    rules: { 'no-console': 'off' },
  },
);
