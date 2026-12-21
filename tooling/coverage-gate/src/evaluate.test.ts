import type { FileCoverageData } from 'istanbul-lib-coverage';
import { describe, expect, it } from 'vitest';
import { config, fileCoverage, floors, scope } from '../tests/builders.ts';
import type { Exclusion, GateConfig } from './config.ts';
import { evaluate } from './evaluate.ts';

const FILE = 'packages/demo/src/a.ts';
const CODE = 'export const a = (x: boolean) => (x ? 1 : 2);';

function gate(
  options: {
    config?: GateConfig;
    sources?: Record<string, string>;
    reports?: Record<string, FileCoverageData[]>;
    changed?: Record<string, number[]>;
  } = {},
) {
  return evaluate({
    config: options.config ?? config(scope('packages/demo/')),
    sources: new Map(Object.entries(options.sources ?? { [FILE]: CODE })),
    reports: new Map(
      Object.entries(
        options.reports ?? { 'packages/demo': [fileCoverage(FILE, { branches: [[1, [1, 1]]] })] },
      ).map(([workspace, files]) => [
        workspace,
        Object.fromEntries(files.map((file) => [file.path, file])),
      ]),
    ),
    changed: new Map(
      Object.entries(options.changed ?? {}).map(([file, lines]) => [file, new Set(lines)]),
    ),
  });
}

const excluding = (exclusion: Omit<Exclusion, 'reason'>): GateConfig => ({
  ...config(scope('packages/demo/')),
  exclusions: [{ ...exclusion, reason: 'No test runner can execute this.' }],
});

describe('evaluate', () => {
  it('passes covered code', () => {
    const result = gate();
    expect(result.problems).toEqual([]);
    expect(result.rows).toEqual([
      { path: 'packages/demo/', files: 1, floors: floors(85), actual: floors(100) },
    ]);
  });

  it('counts every branch of an untested file', () => {
    const untested = 'packages/demo/src/b.ts';
    const result = gate({
      sources: { [FILE]: CODE, [untested]: CODE },
      reports: {
        'packages/demo': [
          fileCoverage(FILE, { branches: [[1, [1, 1]]] }),
          fileCoverage(untested, {
            branches: [[1, [0, 0, 0, 0, 0, 0, 0, 0]]],
            lines: [0],
          }),
        ],
      },
    });
    expect(result.rows[0]?.actual?.branches).toBe(20);
    expect(result.problems).toContain('packages/demo/: branches at 20%, floor is 85%.');
    expect(result.weakest).toEqual([{ file: untested, uncovered: 8 }]);
  });

  it('fails when a file on disk is missing from the report', () => {
    const missing = 'packages/demo/src/forgotten.ts';
    const result = gate({ sources: { [FILE]: CODE, [missing]: CODE } });
    expect(result.problems).toEqual([`${missing}: missing from its workspace's report.`]);
  });

  it('accepts a missing file that has nothing to run', () => {
    const types = 'packages/demo/src/types.ts';
    const result = gate({ sources: { [FILE]: CODE, [types]: 'export type A = string;' } });
    expect(result.problems).toEqual([]);
  });

  it('fails when a report hides the branches of a file with conditions', () => {
    const result = gate({ reports: { 'packages/demo': [fileCoverage(FILE, {})] } });
    expect(result.problems).toEqual([
      `${FILE}: contains conditions, but its report shows no branches.`,
      'packages/demo/: no branches at all, so its branch floor would gate nothing.',
    ]);
  });

  it("ignores another runner's report for the same file", () => {
    const own = fileCoverage(FILE, { branches: [[1, [0, 0]]] });
    const foreign = fileCoverage(FILE, { branches: [[1, [9, 9]]] });
    const result = gate({ reports: { 'packages/demo': [own], 'apps/mobile': [foreign] } });
    expect(result.rows[0]?.actual?.branches).toBe(0);
  });

  it('judges a stricter scope on its own', () => {
    const inner = 'packages/demo/src/visibility/redact.ts';
    const result = gate({
      config: config(
        scope('packages/demo/'),
        scope('packages/demo/src/visibility/', { floors: floors(100) }),
      ),
      sources: { [FILE]: CODE, [inner]: CODE },
      reports: {
        'packages/demo': [
          fileCoverage(FILE, { branches: [[1, [1, 1]]] }),
          fileCoverage(inner, { branches: [[1, [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]]] }),
        ],
      },
    });
    expect(result.problems).toEqual([
      'packages/demo/src/visibility/: branches at 90%, floor is 100%.',
    ]);
  });

  it('fails for a file outside every scope', () => {
    const lost = 'apps/new/src/a.ts';
    const result = gate({ sources: { [FILE]: CODE, [lost]: CODE } });
    expect(result.problems[0]).toMatch(/^apps\/new\/src\/a\.ts: belongs to no scope/);
  });

  it('fails for a scope without files', () => {
    const result = gate({ config: config(scope('packages/demo/'), scope('packages/empty/')) });
    expect(result.problems).toEqual([
      'packages/empty/: no measured files, so its floors would gate nothing.',
    ]);
  });

  it('accepts a pending scope only while it is empty', () => {
    const waiting = scope('packages/later/', { workspace: 'packages/later', pending: '7.1' });
    const later = 'packages/later/src/a.ts';
    expect(gate({ config: config(scope('packages/demo/'), waiting) }).problems).toEqual([]);
    const result = gate({
      config: config(scope('packages/demo/'), waiting),
      sources: { [FILE]: CODE, [later]: CODE },
      reports: {
        'packages/demo': [fileCoverage(FILE, { branches: [[1, [1, 1]]] })],
        'packages/later': [fileCoverage(later, { branches: [[1, [1, 1]]] })],
      },
    });
    expect(result.problems).toEqual([
      'packages/later/: has files, so "pending: 7.1" must be removed.',
    ]);
  });

  it('leaves an excluded file out', () => {
    const generated = 'packages/demo/src/generated/client.ts';
    const result = gate({
      config: excluding({ path: generated, kind: 'generated' }),
      sources: { [FILE]: CODE, [generated]: CODE },
    });
    expect(result.problems).toEqual([]);
  });

  it.each<[string, Omit<Exclusion, 'reason'>, string | undefined, string]>([
    ['a file that is gone', { path: 'a.ts', kind: 'generated' }, undefined, 'no such file'],
    ['hand-written code', { path: 'a.ts', kind: 'generated' }, 'f();', 'not in a "generated"'],
    ['a shell with conditions', { path: 'a.tsx', kind: 'webgl-shell' }, CODE, 'no conditions'],
    ['a long shell', { path: 'a.tsx', kind: 'webgl-shell' }, '\n'.repeat(60), 'at most 60 lines'],
  ])('refuses to exclude %s', (_name, exclusion, text, message) => {
    const result = gate({
      config: excluding(exclusion),
      sources: { [FILE]: CODE, ...(text === undefined ? {} : { [exclusion.path]: text }) },
    });
    expect(result.problems).toEqual([expect.stringContaining(message)]);
  });
});

describe('changed code', () => {
  const report = (hits: number[]) => ({
    'packages/demo': [fileCoverage(FILE, { branches: [[2, hits]], lines: [1, 1] })],
  });
  const many = (covered: number, missed: number) => [
    ...Array<number>(covered).fill(1),
    ...Array<number>(missed).fill(0),
  ];

  it('measures only the lines that changed', () => {
    const result = gate({ reports: report([1, 1]), changed: { [FILE]: [1], 'README.md': [1, 2] } });
    expect(result.changed).toEqual({
      files: 1,
      branches: { covered: 0, total: 0 },
      lines: { covered: 1, total: 1 },
    });
  });

  it('forgives two missed branches in a small change, not three', () => {
    const lenient = config(scope('packages/demo/'));
    const small = gate({ config: lenient, reports: report(many(17, 2)), changed: { [FILE]: [2] } });
    expect(small.problems).toEqual([]);
    const third = gate({ config: lenient, reports: report(many(16, 3)), changed: { [FILE]: [2] } });
    expect(third.problems).toContain('Changed code: 3 of 19 branches are not covered.');
  });

  it('asks for 85% in a larger change', () => {
    const ok = gate({ reports: report(many(17, 3)), changed: { [FILE]: [2] } });
    expect(ok.problems).toEqual([]);
    const low = gate({ reports: report(many(16, 4)), changed: { [FILE]: [2] } });
    expect(low.problems).toContain('Changed code: 4 of 20 branches are not covered.');
  });
});
