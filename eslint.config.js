import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Which workspace may import which. This is the architecture in section 4 of the roadmap.
 * A new workspace must be added here before anything can import it. A folder inside a workspace may
 * have a line of its own below it, which then counts for that folder instead.
 *
 * @type {Record<string, string[]>}
 */
export const LAYERS = {
  'packages/domain': [],
  'packages/contracts': ['domain'],
  'packages/db': ['domain', 'contracts'],
  'packages/core': ['domain', 'contracts', 'db'],
  'packages/ui': ['domain'],
  // Pages ask src/server, which knows who is looking. They never reach the database themselves (R6).
  'apps/web': ['domain', 'contracts', 'core', 'ui'],
  'apps/web/src/server': ['domain', 'contracts', 'db', 'core'],
  'apps/web/tests': ['domain', 'contracts', 'db', 'core', 'ui'],
  'apps/web/browser': ['domain', 'contracts', 'db', 'core', 'ui'],
  'apps/worker': ['domain', 'contracts', 'db', 'core'],
  'apps/mobile': ['domain', 'contracts'],
  'tooling/repository': [],
  'tooling/coverage-gate': ['repository'],
  'tooling/ratchets': ['repository'],
  // The still pictures of the map have the colours of the map.
  'tooling/places': ['domain', 'ui'],
  'tooling/textures': [],
  'tooling/nightly': [],
};

const OPENED_DATABASE = {
  regex: '/server/database(?:\\.ts)?$',
  message: 'Only the files beside it may open the database. Everything else asks a use case.',
};

const DATABASE_DRIVERS = {
  regex: '^(?:pg|pg-.+|@prisma/.+|prisma)(?:/|$)',
  message: 'Only packages/db talks to the database.',
};

/** @type {import('eslint').Linter.Config} */
export const syntaxRule = {
  name: 'sql-in-packages-db-and-values-outside-browser-files',
  files: ['{apps,packages}/**/*.{ts,tsx}'],
  ignores: ['packages/db/**'],
  rules: {
    'no-restricted-syntax': [
      'error',
      ...[
        'MemberExpression[property.name=/^\\$(?:query|execute)Raw/]',
        'MemberExpression[property.value=/^\\$(?:query|execute)Raw/]',
        'Property[key.name=/^\\$(?:query|execute)Raw/]',
        'Literal[value=/\\bset_config\\b/]',
        'TemplateElement[value.raw=/\\bset_config\\b/]',
      ].map((selector) => ({
        selector,
        message: 'SQL and the viewer setting belong in packages/db, where row-level security is.',
      })),
      {
        selector:
          'Program:has(> ExpressionStatement[directive="use client"]) > ExportNamedDeclaration > VariableDeclaration',
        message:
          "Server code gets a reference to a script file instead of this value. Keep it in a file without 'use client'.",
      },
      ...[
        'Program:has(> ExpressionStatement[directive="use client"]) > ImportDeclaration[importKind!="type"][source.value=/^next-intl|\\/i18n\\/routing\\.ts$/]',
        // Its links are for browsers, and come along with whatever else is taken from there.
        'ImportDeclaration[source.value="next-intl/navigation"]',
      ].map((selector) => ({
        selector,
        message:
          'Every page would load the translating, or all addresses. Texts and addresses are handed on as properties.',
      })),
    ],
  },
};

/** @type {import('eslint').Linter.Config} */
export const chanceRule = {
  name: 'chance-that-nobody-can-guess',
  files: ['{apps,packages}/*/{src,app}/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-properties': [
      'error',
      {
        object: 'Math',
        property: 'random',
        message: 'Its numbers can be guessed. Take randomBytes, randomInt or randomUUID.',
      },
    ],
  },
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
          ...(workspace === 'packages/db' ? [] : [DATABASE_DRIVERS]),
          OPENED_DATABASE,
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
    ignores: [
      '**/node_modules/',
      '**/coverage/',
      '**/.stryker-tmp/',
      '**/.next/',
      '**/generated/',
      '**/next-env.d.ts',
    ],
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
  syntaxRule,
  chanceRule,
  {
    name: 'command-line-tools-may-print',
    files: ['tooling/*/src/{,*-}cli.ts', 'packages/*/scripts/*.ts'],
    rules: { 'no-console': 'off' },
  },
);
