import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openGit, type Git } from '@rodnapamet/repository';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Rule } from './rule.ts';
import { RULES } from './rules/index.ts';
import { runRatchets } from './run.ts';

const BASELINE = 'tooling/ratchets/baselines/R2.json';
let root: string;
let git: Git;

/** Finds every file named "bad". */
const rule: Rule = {
  id: 'R2',
  title: 'No bad files',
  measure: ({ files }) => ({
    inspected: files.length,
    findings: files
      .filter((file) => file.includes('bad'))
      .map((file) => ({ file, line: 1, excerpt: 'bad' })),
  }),
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'ratchets-'));
  git = openGit(root);
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  commit(BASELINE, '{ "allowed": 0 }');
  git('switch', '--quiet', '--create', 'work');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function commit(file: string, text: string): void {
  write(file, text);
  git('add', '-A');
  git('commit', '--quiet', '--message', file);
}

function run({ rules = [rule], baseRef = 'main' }: { rules?: Rule[]; baseRef?: string } = {}) {
  const lines: string[] = [];
  const print = (line: string) => lines.push(line);
  const code = runRatchets({ root, baseRef, rules, today: new Date('2027-01-20'), print });
  return { code, lines };
}

describe('runRatchets', () => {
  it('prints one line for a rule that holds', () => {
    expect(run()).toEqual({ code: 0, lines: ['R2  ok    0/0 of 1 inspected  No bad files'] });
  });

  it('fails and says where a rule is broken', () => {
    commit('src/bad.ts', '');
    const { code, lines } = run();
    expect(code).toBe(1);
    expect(lines).toContain('            src/bad.ts:1  bad');
  });

  it('does not accept a raised limit', () => {
    commit('src/bad.ts', '');
    commit(BASELINE, '{ "allowed": 1 }');
    expect(run()).toMatchObject({
      code: 1,
      lines: [expect.stringContaining('FAIL'), expect.stringContaining('rose from 0 to 1')],
    });
  });

  it('shows a rule that waits for its subject', () => {
    commit('tooling/ratchets/baselines/R7.json', '{ "allowed": 0, "pending": "2.2" }');
    const waiting: Rule = { ...rule, id: 'R7', measure: () => ({ inspected: 0, findings: [] }) };
    expect(run({ rules: [rule, waiting] })).toMatchObject({
      code: 0,
      lines: [expect.any(String), expect.stringMatching(/^R7 {2}wait/)],
    });
  });

  it('fails for a rule without a baseline', () => {
    const { code, lines } = run({ rules: [rule, { ...rule, id: 'R7' }] });
    expect(code).toBe(1);
    expect(lines[1]).toContain('R7.json is missing');
  });

  it('fails when a rule was removed', () => {
    const { code, lines } = run({ rules: [] });
    expect(code).toBe(1);
    expect(lines).toEqual([`FAIL  ${BASELINE} has no rule any more. Rules are not removed.`]);
  });

  it('fails when there is nothing to compare with', () => {
    const { code, lines } = run({ baseRef: 'origin/main' });
    expect(code).toBe(1);
    expect(lines[0]).toContain('no merge base');
  });
});

describe('command line', () => {
  it('ends with a non-zero exit code and one line per rule', () => {
    for (const { id } of RULES) {
      write(`tooling/ratchets/baselines/${id}.json`, '{ "allowed": 0, "pending": "9.9" }');
    }
    commit('src/a.ts', 'let x: any;');
    const result = spawnSync(process.execPath, [path.join(import.meta.dirname, 'cli.ts')], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, RATCHET_BASE: 'main' },
    });
    expect(result.status).toBe(1);
    expect(result.stdout.split('\n').filter((line) => /^R\d/u.test(line))).toHaveLength(
      RULES.length,
    );
    expect(result.stdout).toContain('src/a.ts:1  x: any');
  });
});
