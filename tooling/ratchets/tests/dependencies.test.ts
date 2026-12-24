import path from 'node:path';
import { openRepository } from '@rodnapamet/repository';
import { describe, expect, it } from 'vitest';

const LIST = 'docs/dependencies.md';

interface Manifest {
  readonly dependencies?: Readonly<Record<string, string>>;
}

/** Each package from others that a workspace needs to run: "name in folder". */
function needed(manifests: ReadonlyMap<string, Manifest>): string[] {
  return [...manifests].flatMap(([file, { dependencies = {} }]) =>
    Object.keys(dependencies)
      .filter((name) => !name.startsWith('@rodnapamet/'))
      .map((name) => `${name} in ${path.dirname(file)}`),
  );
}

/** Each line of the list that gives a reason: "| `name` | `folder`, `folder` | Why |". */
function explained(page: string): string[] {
  return page.split('\n').flatMap((line) => {
    const [, name = '', folders = '', reason = ''] = line.split('|').map((cell) => cell.trim());
    if (!name.startsWith('`') || reason.split(' ').length < 4) return [];
    return folders
      .replaceAll('`', '')
      .split(', ')
      .map((folder) => `${name.replaceAll('`', '')} in ${folder}`);
  });
}

describe('packages from others', () => {
  it('have a line that says why we need them, and the list names no others', () => {
    const { files, read } = openRepository(path.join(import.meta.dirname, '../../..'));
    const manifests = files.filter((file) => /^(?:.+\/)?package\.json$/u.test(file));
    const list = explained(read(LIST));
    expect(list.length).toBeGreaterThan(10);
    expect(list.toSorted()).toEqual(
      needed(
        new Map(manifests.map((file) => [file, JSON.parse(read(file)) as Manifest])),
      ).toSorted(),
    );
  });

  it('are missed when they have no line or no reason', () => {
    const manifests = new Map([
      ['apps/a/package.json', { dependencies: { zod: '1.0.0', '@rodnapamet/domain': '*' } }],
    ]);
    expect(needed(manifests)).toEqual(['zod in apps/a']);
    const row = (reason: string) => `| \`zod\` | \`apps/a\`, \`apps/b\` | ${reason} |`;
    expect(explained(row('Checks what comes from outside'))).toEqual([
      'zod in apps/a',
      'zod in apps/b',
    ]);
    expect(explained(row('Needed'))).toEqual([]);
  });
});
