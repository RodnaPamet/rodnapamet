import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openGit, type Git } from '@rodnapamet/repository';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPTS = path.join(import.meta.dirname, '../../../.github/scripts');

describe('the "required" job', () => {
  type Jobs = Record<string, { result: string; outputs?: Record<string, string> }>;

  const fine: Jobs = {
    test: { result: 'success' },
    dependencies: { result: 'success' },
    guarded: { result: 'success', outputs: { changed: 'false' } },
    approval: { result: 'skipped' },
  };

  function required(jobs: Jobs, event = 'pull_request') {
    const result = spawnSync(path.join(SCRIPTS, 'check-required.sh'), {
      encoding: 'utf8',
      env: { ...process.env, NEEDS: JSON.stringify(jobs), EVENT: event },
    });
    return { passed: result.status === 0, output: result.stdout + result.stderr };
  }

  it('passes when every job succeeded', () => {
    expect(required(fine)).toEqual({ passed: true, output: 'All 4 jobs are fine.\n' });
  });

  it.each(['failure', 'cancelled', 'skipped'])('fails when a job ends as %s', (result) => {
    const { passed, output } = required({ ...fine, test: { result } });
    expect(passed).toBe(false);
    expect(output).toContain(`test: ${result}`);
  });

  it('waits for approval when limits changed, or when nobody could tell', () => {
    const changed = { result: 'success', outputs: { changed: 'true' } };
    expect(required({ ...fine, guarded: changed }).passed).toBe(false);
    expect(required({ ...fine, guarded: changed, approval: { result: 'success' } }).passed).toBe(
      true,
    );
    expect(required({ ...fine, guarded: { result: 'success', outputs: {} } }).passed).toBe(false);
  });

  it('allows the dependency review to be skipped only outside pull requests', () => {
    const skipped = { ...fine, dependencies: { result: 'skipped' } };
    expect(required(skipped, 'push').passed).toBe(true);
    expect(required(skipped).passed).toBe(false);
  });

  it('fails when there is nothing to judge', () => {
    expect(required({}).passed).toBe(false);
  });
});

describe('the search for changed limits', () => {
  let root: string;
  let git: Git;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'guarded-'));
    git = openGit(root);
    git('init', '--quiet', '--initial-branch=main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    commit('README.md');
    git('switch', '--quiet', '--create', 'work');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function commit(file: string): void {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), file);
    git('add', '-A');
    git('commit', '--quiet', '--message', file);
  }

  function look(base = 'main') {
    return spawnSync(path.join(SCRIPTS, 'find-guarded-changes.sh'), [base], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_OUTPUT: path.join(root, '.git', 'output') },
    });
  }

  it.each([
    'coverage-floors.json',
    'tooling/ratchets/baselines/R2.json',
    'apps/web/e2e/golden/home.png',
    'budgets.json',
    'speed.json',
    'packages/domain/stryker.config.json',
  ])('reports %s', (file) => {
    commit(file);
    expect(look().stdout).toContain(`${file}\nchanged=true`);
  });

  it('ignores other files', () => {
    commit('packages/domain/src/a.ts');
    expect(look().stdout).toContain('changed=false');
  });

  it('fails instead of saying "nothing changed" when it cannot compare', () => {
    expect(look('missing').status).not.toBe(0);
    expect(look('missing').stdout).not.toContain('changed=false');
  });
});
