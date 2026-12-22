import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const WORKSPACE = path.join(import.meta.dirname, '..');
const STRYKER = path.join(WORKSPACE, 'node_modules/.bin/stryker');
const CONFIGURATION = ['stryker.config.json', 'vitest.mutation.config.ts'];

/** Runs `pnpm test:mutation`, with our own settings, on a rule that has only the given examples. */
function survives(examples: readonly (readonly [age: number, adult: boolean])[]): boolean {
  mkdirSync(path.join(WORKSPACE, '.stryker-tmp'), { recursive: true });
  const project = mkdtempSync(path.join(WORKSPACE, '.stryker-tmp/planted-'));
  try {
    for (const file of CONFIGURATION) {
      copyFileSync(path.join(WORKSPACE, file), path.join(project, file));
    }
    writeFileSync(path.join(project, 'package.json'), '{ "type": "module" }');
    mkdirSync(path.join(project, 'src'));
    writeFileSync(
      path.join(project, 'src/adult.ts'),
      'export const isAdult = (age: number) => age >= 18;',
    );
    writeFileSync(
      path.join(project, 'src/adult.test.ts'),
      `import { expect, it } from 'vitest';
       import { isAdult } from './adult.ts';
       it.each(${JSON.stringify(examples)})('%s', (age, adult) => {
         expect(isAdult(age)).toBe(adult);
       });`,
    );
    const { status, stdout, stderr } = spawnSync(STRYKER, ['run'], {
      cwd: project,
      encoding: 'utf8',
    });
    expect(stdout + stderr).toContain('Final mutation score');
    return status !== 0;
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

describe('the search for tests that prove nothing', () => {
  it('fails when a mistake in the code goes unnoticed', () => {
    expect(survives([[40, true]])).toBe(true);
  }, 60_000);

  it('passes when the tests notice every mistake', () => {
    expect(
      survives([
        [17, false],
        [18, true],
        [40, true],
      ]),
    ).toBe(false);
  }, 60_000);
});
