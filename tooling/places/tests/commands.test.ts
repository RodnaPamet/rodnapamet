import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalogue } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { folderOf, newFolder, smallWorld } from './world.ts';

let home: string;
let file: string;

beforeEach(() => {
  home = newFolder();
  mkdirSync(path.join(home, 'packages/db/data'), { recursive: true });
  file = path.join(home, 'packages/db/data/places.json');
  vi.spyOn(process, 'cwd').mockReturnValue(home);
  process.exitCode = 0;
  return () => {
    process.exitCode = 0;
  };
});

async function run(command: 'cli' | 'app-list-cli', ...args: string[]) {
  vi.resetModules();
  const argv = process.argv;
  const log = vi.spyOn(console, 'log').mockReturnValue();
  const error = vi.spyOn(console, 'error').mockReturnValue();
  process.argv = ['node', command, ...args];
  try {
    await (command === 'cli' ? import('../src/cli.ts') : import('../src/app-list-cli.ts'));
  } finally {
    process.argv = argv;
  }
  const textOf = (calls: readonly unknown[][]) => calls.map(([text]) => String(text)).join('\n');
  return { code: process.exitCode, out: textOf(log.mock.calls), err: textOf(error.mock.calls) };
}

describe('the command that imports the places', () => {
  it('only shows the difference, until it is told to write', async () => {
    const folder = folderOf(smallWorld());
    const shown = await run('cli', folder);
    expect(shown.out).toContain('Settlements: 4 (4 new, 0 changed, 0 gone)');
    expect(shown.out).toContain('Nothing is written. Add --write');
    expect(existsSync(file)).toBe(false);

    expect((await run('cli', '--write', folder)).out).toContain('Written to packages/db/data/');
    const written = readFileSync(file, 'utf8');
    expect((JSON.parse(written) as Catalogue).settlements).toHaveLength(4);

    const again = await run('cli', folder, '--write');
    expect(again.out).toContain('Settlements: 4 (0 new, 0 changed, 0 gone)');
    expect(readFileSync(file, 'utf8')).toBe(written);
  });

  it('stops, if there is a list that it cannot read, for every place would get a new id', async () => {
    const folder = folderOf(smallWorld());
    writeFileSync(file, '{ "validOn": ');
    await expect(run('cli', folder, '--write')).rejects.toThrow(SyntaxError);
    expect(readFileSync(file, 'utf8')).toBe('{ "validOn": ');
  });

  it.each([[[]], [['one', 'two']]])('says how to use it, if called with %j', async (args) => {
    expect(await run('cli', ...args)).toMatchObject({
      code: 2,
      err: 'Usage: pnpm places <folder with the official files> [--write]',
    });
  });
});

describe('the command that compares the list of the old app', () => {
  it('prints what is clear and what is left', async () => {
    await run('cli', folderOf(smallWorld()), '--write');
    const list = path.join(home, 'Mesta.json');
    const entry = { Kod: '1', Name: 'Баня', Type: 'с.', Oblast: 'BGS', Obstina: 'BGS17' };
    writeFileSync(list, `\uFEFF${JSON.stringify([entry])}`);
    const { code, out } = await run('app-list-cli', list);
    expect(code).toBe(0);
    expect(out).toContain('Clear: 1\n');
    expect(out).toContain('Only in our catalogue: 3\n');
  });

  it.each([[[]], [['one', 'two']]])('says how to use it, if called with %j', async (args) => {
    const { code, err } = await run('app-list-cli', ...args);
    expect(code).toBe(2);
    expect(err).toContain('<Mesta.json of the old app>');
  });
});
