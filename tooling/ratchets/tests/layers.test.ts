import { openRepository } from '@rodnapamet/repository';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import { LAYERS, layerRules } from '../../../eslint.config.js';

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
});
