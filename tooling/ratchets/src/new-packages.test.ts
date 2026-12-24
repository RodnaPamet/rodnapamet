import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { askNpm, checkNewPackages, type AskForDates } from './new-packages.ts';

const NOW = new Date('2027-01-10T12:00:00Z');
const OLD = '2027-01-08T12:00:00Z';
const YOUNG = '2027-01-08T12:00:01Z';
const SETTINGS = 'minimumReleaseAge: 2880\n';

const FROM_NPM = '{integrity: sha512-abc}';

function lockFile(packages: Readonly<Record<string, string>>): string {
  const lines = Object.entries(packages).map(
    ([id, resolution]) => `  '${id}':\n    resolution: ${resolution}\n`,
  );
  return `lockfileVersion: '9.0'\npackages:\n${lines.join('')}`;
}

const DATES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '@scope/old': { '1.0.0': OLD },
  young: { '2.0.0': YOUNG, '1.0.0': OLD },
};

interface Change {
  readonly packages: Readonly<Record<string, string>>;
  readonly settings?: string;
  readonly settingsBefore?: string | undefined;
}

async function check({ packages, settings = SETTINGS, ...before }: Change) {
  const { settingsBefore = SETTINGS } = before;
  const askForDates = vi.fn<AskForDates>((name) => Promise.resolve(DATES[name] ?? {}));
  const printed: string[] = [];
  const code = await checkNewPackages({
    read: (file) => (file === 'pnpm-lock.yaml' ? lockFile(packages) : settings),
    readBefore: (file) =>
      file === 'pnpm-lock.yaml' ? lockFile({ 'known@1.0.0': FROM_NPM }) : settingsBefore,
    askForDates,
    now: NOW,
    print: (line) => printed.push(line),
  });
  return { code, printed, asked: askForDates.mock.calls.map(([name]) => name) };
}

describe('checkNewPackages', () => {
  it('asks only about packages that the change brings', async () => {
    const packages = { 'known@1.0.0': FROM_NPM, '@scope/old@1.0.0': FROM_NPM };
    expect(await check({ packages })).toEqual({
      code: 0,
      printed: ['1 new packages, 0 problems.'],
      asked: ['@scope/old'],
    });
  });

  it('refuses a version younger than two days', async () => {
    const { code, printed } = await check({
      packages: { 'young@2.0.0': FROM_NPM, 'young@1.0.0': FROM_NPM },
    });
    expect(code).toBe(1);
    expect(printed).toEqual([
      'young@2.0.0 is 2879 minutes old, and must be 2880.',
      '2 new packages, 1 problems.',
    ]);
  });

  it('refuses a version that npm does not know', async () => {
    const { printed } = await check({ packages: { 'young@3.0.0': FROM_NPM } });
    expect(printed[0]).toBe('young@3.0.0 is unknown to npm.');
  });

  it.each([
    ['an address', '{integrity: sha512-abc, tarball: https://example.org/a.tgz}'],
    ['a repository', '{commit: abc, repo: https://example.org/a.git, type: git}'],
    ['nothing', '{}'],
  ])('refuses a package that comes from %s', async (_, resolution) => {
    const { code, printed } = await check({ packages: { '@scope/old@1.0.0': resolution } });
    expect(code).toBe(1);
    expect(printed[0]).toBe('@scope/old@1.0.0 does not come from npm.');
  });

  it('does not let a change lower the limit for itself', async () => {
    const packages = { 'young@2.0.0': FROM_NPM };
    expect((await check({ packages, settings: 'minimumReleaseAge: 0\n' })).code).toBe(1);
  });

  it('accepts a young version that the settings name, as pnpm does', async () => {
    const settings = `${SETTINGS}minimumReleaseAgeExclude: ['young@2.0.0']\n`;
    expect((await check({ packages: { 'young@2.0.0': FROM_NPM }, settings })).code).toBe(0);
  });

  it('fails when there was no limit to compare with', async () => {
    const packages = { '@scope/old@1.0.0': FROM_NPM };
    await expect(check({ packages, settingsBefore: 'packages: []\n' })).rejects.toThrow(
      'had no minimumReleaseAge',
    );
  });

  it('looks at every package of a large change', async () => {
    const packages = Object.fromEntries(
      Array.from({ length: 45 }, (_, index) => [`many-${String(index)}@1.0.0`, FROM_NPM]),
    );
    const { printed, asked } = await check({ packages });
    expect(asked).toHaveLength(45);
    expect(printed.at(-1)).toBe('45 new packages, 45 problems.');
  });

  it('takes every package for new when there was no lock file', async () => {
    const print = vi.fn<(line: string) => void>();
    const code = await checkNewPackages({
      read: (file) => (file === 'pnpm-lock.yaml' ? "packages: { 'old@1.0.0': {} }" : SETTINGS),
      readBefore: (file) => (file === 'pnpm-lock.yaml' ? undefined : SETTINGS),
      askForDates: () => Promise.resolve({}),
      now: NOW,
      print,
    });
    expect(code).toBe(1);
    expect(print.mock.calls).toEqual([
      ['old@1.0.0 does not come from npm.'],
      ['1 new packages, 1 problems.'],
    ]);
  });

  it('fails when there were no settings at all', async () => {
    const answer = checkNewPackages({
      read: () => SETTINGS,
      readBefore: () => undefined,
      askForDates: () => Promise.resolve({}),
      now: NOW,
      print: () => undefined,
    });
    await expect(answer).rejects.toThrow('had no minimumReleaseAge');
  });
});

describe('command line', () => {
  it('compares the folder with the commit it was asked about', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'new-packages-'));
    onTestFinished(() => {
      rmSync(root, { recursive: true });
    });
    const git = (...words: string[]) => execFileSync('git', words, { cwd: root });
    writeFileSync(path.join(root, 'pnpm-workspace.yaml'), SETTINGS);
    writeFileSync(path.join(root, 'pnpm-lock.yaml'), lockFile({ 'known@1.0.0': FROM_NPM }));
    git('init', '--quiet', '--initial-branch=main');
    git('add', '.');
    git(
      '-c',
      'user.name=T',
      '-c',
      'user.email=t@t',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'a',
    );
    const elsewhere = '{tarball: https://example.org/a.tgz}';
    writeFileSync(path.join(root, 'pnpm-lock.yaml'), lockFile({ 'known@2.0.0': elsewhere }));

    vi.stubEnv('RATCHET_BASE', 'main');
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    const print = vi.spyOn(console, 'log').mockReturnValue();
    const { exitCode } = process;
    onTestFinished(() => {
      process.exitCode = exitCode;
    });
    await import('./new-packages-cli.ts');
    expect(process.exitCode).toBe(1);
    expect(print.mock.calls).toEqual([
      ['known@2.0.0 does not come from npm.'],
      ['1 new packages, 1 problems.'],
    ]);
  });
});

describe('askNpm', () => {
  function answer(status: number, body: object) {
    const ask = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    );
    vi.stubGlobal('fetch', ask);
    return ask;
  }

  it('returns when each version appeared', async () => {
    const ask = answer(200, { time: { '1.0.0': OLD } });
    expect(await askNpm('@scope/old')).toEqual({ '1.0.0': OLD });
    expect(ask).toHaveBeenCalledWith('https://registry.npmjs.org/%40scope%2Fold');
  });

  it('asks for one package, whatever the lock file calls it', async () => {
    const ask = answer(404, {});
    await askNpm('@scope/old/../../other?full');
    expect(ask).toHaveBeenCalledWith(
      'https://registry.npmjs.org/%40scope%2Fold%2F..%2F..%2Fother%3Ffull',
    );
  });

  it('knows no dates of a package that does not exist or names none', async () => {
    answer(404, {});
    expect(await askNpm('missing')).toEqual({});
    answer(200, {});
    expect(await askNpm('silent')).toEqual({});
  });

  it('fails when npm cannot answer', async () => {
    answer(503, {});
    await expect(askNpm('a')).rejects.toThrow('npm answered 503 about a.');
  });
});
