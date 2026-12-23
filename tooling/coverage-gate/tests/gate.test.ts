import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { CoverageMapData } from 'istanbul-lib-coverage';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runGate } from '../src/run.ts';
import { stampWorkspace } from '../src/sources.ts';
import { fileCoverage, floors } from './builders.ts';

const FILE = 'packages/demo/src/a.ts';
const CLI = path.join(import.meta.dirname, '../src/cli.ts');

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'gate-'));
  git('init', '--quiet', '--initial-branch=main');
  write('.gitignore', 'coverage/\n');
  write(FILE, 'export const a = (x: boolean) => (x ? 1 : 2);\n');
  writeFloors(90);
  commit('start');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function git(...args: string[]): string {
  const identity = ['user.name=Test', 'user.email=test@example.invalid', 'commit.gpgsign=false'];
  return execFileSync('git', [...identity.flatMap((each) => ['-c', each]), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function commit(message: string): void {
  git('add', '-A');
  git('commit', '--quiet', '--message', message);
}

function writeFloors(value: number): void {
  const scope = { path: 'packages/demo/', workspace: 'packages/demo', floors: floors(value) };
  write('coverage-floors.json', JSON.stringify({ scopes: [scope] }));
}

/** Stands in for a test run that hit the two branches as given. */
function measure(hits: number[], file = FILE): void {
  const entry = fileCoverage(path.join(root, file), { branches: [[1, hits]] });
  write('packages/demo/coverage/coverage-final.json', JSON.stringify({ [entry.path]: entry }));
  stampWorkspace(root, path.join(root, 'packages/demo'));
}

function gate(baseRef = 'main') {
  const lines: string[] = [];
  const code = runGate({ root, baseRef, print: (line) => lines.push(line) });
  return { code, output: lines.join('\n') };
}

describe('runGate', () => {
  it('passes a covered change', () => {
    git('switch', '--quiet', '--create', 'work');
    write(FILE, 'export const a = (x: boolean) => (x ? 3 : 4);\n');
    commit('change');
    measure([1, 1]);
    const { code, output } = gate();
    expect(output).toContain('Coverage gate passed.');
    expect(output).toContain('changed code: 1 files, 2/2 branches, 1/1 lines');
    expect(code).toBe(0);
  });

  it('fails when branches fall below the floor', () => {
    measure([1, 0]);
    const { code, output } = gate();
    expect(output).toContain('branches at 50%, floor is 90%');
    expect(output).toContain(`1 uncovered  ${FILE}`);
    expect(code).toBe(1);
  });

  it('counts new files that are not committed yet', () => {
    measure([1, 1]);
    write('packages/demo/src/new.ts', 'export const b = 1;\n');
    stampWorkspace(root, path.join(root, 'packages/demo'));
    expect(gate().output).toContain('packages/demo/src/new.ts: missing from its workspace');
  });

  it('refuses a lowered floor', () => {
    git('switch', '--quiet', '--create', 'work');
    writeFloors(86);
    commit('lower');
    measure([1, 1]);
    const { code, output } = gate();
    expect(output).toContain('branches floor fell from 90 to 86');
    expect(code).toBe(1);
  });

  it('compares main with its previous commit', () => {
    writeFloors(86);
    commit('lower on main');
    measure([1, 1]);
    expect(gate().output).toContain('branches floor fell from 90 to 86');
  });

  it('accepts the first commit that introduces floors', () => {
    git('switch', '--quiet', '--orphan', 'other');
    write('README.md', 'x');
    commit('unrelated start');
    write(FILE, 'export const a = (x: boolean) => (x ? 1 : 2);\n');
    writeFloors(90);
    commit('add gate');
    measure([1, 1]);
    expect(gate('other').code).toBe(0);
  });

  it('refuses a report made from different code', () => {
    measure([1, 1]);
    write(FILE, 'export const a = (x: boolean) => (x ? 5 : 6);\n');
    const { code, output } = gate();
    expect(output).toContain('the report was made from different code');
    expect(code).toBe(1);
  });

  it('refuses a missing report', () => {
    expect(gate().output).toContain('packages/demo has no coverage report');
  });

  it('refuses a missing merge base', () => {
    measure([1, 1]);
    const { code, output } = gate('origin/main');
    expect(output).toContain('no merge base with origin/main');
    expect(code).toBe(1);
  });
});

describe('command line', () => {
  it('ends with a non-zero exit code on a failing project', () => {
    measure([0, 0]);
    const run = spawnSync(process.execPath, [CLI], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, COVERAGE_BASE: 'main' },
    });
    expect(run.stdout).toContain('FAILED');
    expect(run.status).toBe(1);
  });
});

describe('the test runner', () => {
  it('reports every branch of a file that no test loads', () => {
    const project = path.join(import.meta.dirname, '../fixtures/untested-project');
    const out = path.join(root, 'report');
    const vitest = path.join(import.meta.dirname, '../node_modules/vitest/vitest.mjs');
    const run = spawnSync(process.execPath, [vitest, 'run', `--coverage.reportsDirectory=${out}`], {
      cwd: project,
      encoding: 'utf8',
      env: { ...process.env, VITEST: undefined },
    });
    expect(run.status, run.stderr).toBe(0);
    const report = JSON.parse(
      readFileSync(path.join(out, 'coverage-final.json'), 'utf8'),
    ) as CoverageMapData;
    const untested = Object.values(report).find((file) => file.path.endsWith('/untested.ts'));
    expect(Object.values(untested?.b ?? {}).flat()).toHaveLength(12);
    expect(Object.values(untested?.b ?? {}).flat()).not.toContain(1);
  });
});
