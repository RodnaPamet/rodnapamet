import { openRepository } from '@rodnapamet/repository';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import { chanceRule, LAYERS, layerRules, syntaxRule } from '../../../eslint.config.js';

const linter = new Linter();
const packages = Object.keys(LAYERS).filter((workspace) => !workspace.startsWith('apps/'));

/** Lints one import as if it stood in that workspace, with the rules this repository uses. */
function problems(workspace: string, imported: string): number {
  return linter.verify(`import '${imported}';`, layerRules, `${workspace}/src/a.ts`).length;
}

describe('layers', () => {
  it.each(Object.entries(LAYERS))('%s may import only %j', (workspace, allowed) => {
    const accepted = packages.filter((target) => {
      const name = target.replace(/^.*\//u, '');
      const whole = problems(workspace, `@rodnapamet/${name}`);
      expect(problems(workspace, `@rodnapamet/${name}/part`)).toBe(whole);
      return whole === 0;
    });
    expect(accepted.map((target) => target.replace(/^.*\//u, ''))).toEqual(
      packages
        .map((target) => target.replace(/^.*\//u, ''))
        .filter((name) => allowed.includes(name)),
    );
  });

  it('knows every workspace on disk', () => {
    const { files } = openRepository(new URL('../../..', import.meta.url).pathname);
    const workspaces = files
      .filter((file) => /^(?:apps|packages|tooling)\/[^/]+\/package\.json$/u.test(file))
      .map((file) => file.replace('/package.json', ''));
    expect(Object.keys(LAYERS)).toEqual(expect.arrayContaining(workspaces));
  });

  it('refuses a way around the package name', () => {
    expect(problems('packages/domain', '../../../packages/db/src/index.ts')).toBe(1);
    expect(problems('packages/domain', './names.ts')).toBe(0);
  });

  it('keeps the database out of pages and routes', () => {
    for (const way of ['@rodnapamet/db', '../src/server/database.ts', './server/database']) {
      expect(problems('apps/web/app', way)).toBe(1);
      expect(problems('apps/web/src/home', way)).toBe(1);
    }
    expect(problems('apps/web/src/server', '@rodnapamet/db')).toBe(0);
    expect(problems('apps/web/src/server', './database.ts')).toBe(0);
  });
});

describe('SQL', () => {
  const check = (code: string, workspace = 'packages/core') =>
    linter.verify(code, [...layerRules, syntaxRule], `${workspace}/src/a.ts`).length;

  it.each([
    'tx.$queryRaw`SELECT 1`;',
    "tx.$executeRawUnsafe('SELECT 1');",
    "tx['$queryRaw'](x);",
    'const { $queryRaw } = tx;',
    `run("SELECT set_config('app.user_id', 'x', true)");`,
    'run(`SELECT set_config(${name})`);',
    "import 'pg';",
    "import 'pg/lib/client.js';",
    "import '@prisma/client';",
  ])('is refused outside packages/db: %s', (code) => {
    expect(check(code)).toBe(1);
    expect(check(code, 'packages/db')).toBe(0);
  });

  it('does not disturb other code', () => {
    expect(check("import 'pgp'; tx.person.findMany({ take: 1 }); run('SELECT');")).toBe(0);
  });
});

describe("Files marked 'use client'", () => {
  const check = (code: string) => linter.verify(code, [syntaxRule], 'packages/ui/src/a.tsx').length;

  it('export components, and no values that server code would read', () => {
    expect(check("'use client'; export const KEY = 'text';")).toBe(1);
    expect(check("'use client'; const KEY = 'text'; export function Part() { return KEY; }")).toBe(
      0,
    );
    expect(check("export const KEY = 'text';")).toBe(0);
  });

  it('bring neither the translating nor the list of addresses into the browser', () => {
    for (const from of ['next-intl', 'next-intl/routing', '../i18n/routing.ts'])
      expect(check(`'use client'; import { a } from '${from}'; a();`), from).toBe(1);
    expect(
      check("'use client'; import { LOCALES } from '../i18n/locales.ts'; LOCALES.at(0);"),
    ).toBe(0);
    expect(check("import { useTranslations } from 'next-intl'; useTranslations();")).toBe(0);
    expect(
      check("import { createNavigation } from 'next-intl/navigation'; createNavigation();"),
    ).toBe(1);
  });
});

describe('chance', () => {
  const check = (code: string, file: string) => linter.verify(code, [chanceRule], file).length;

  it('comes from the system, whose numbers nobody can guess', () => {
    for (const code of ['Math.random();', "Math['random']();", 'const { random } = Math;']) {
      expect(check(code, 'packages/core/src/a/b.ts')).toBe(1);
      expect(check(code, 'apps/web/app/a.tsx')).toBe(1);
    }
    expect(check('randomBytes(32); Math.round(1.5);', 'packages/core/src/a/b.ts')).toBe(0);
  });
});
