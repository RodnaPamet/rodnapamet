import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    '.github/dependency-review.yml',
    '.github/scripts/check-required.sh',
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

describe('the wait for findings', () => {
  const GITHUB = 'github-advanced-security';
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'findings-'));
    // Answers like GitHub: one prepared answer after another, and the last one again and again.
    writeFileSync(
      path.join(root, 'gh'),
      `#!/usr/bin/env bash
cd "${root}"
echo "$*" >> asked
file=$(ls answer-* | head -n 1)
[[ $(ls answer-* | wc -l) -eq 1 ]] || trap 'rm "$file"' EXIT
grep -v '^offline$' "$file"
`,
      { mode: 0o755 },
    );
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function check(app: string, conclusion: string | null): string {
    return JSON.stringify({ check_runs: [{ app: { slug: app }, conclusion }] });
  }

  function wait(answers: readonly string[], seconds = 5) {
    for (const [index, answer] of answers.entries()) {
      writeFileSync(path.join(root, `answer-${String(index)}`), `${answer}\n`);
    }
    const result = spawnSync(path.join(SCRIPTS, 'check-security-findings.sh'), ['abc123'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${root}:${process.env['PATH'] ?? ''}`,
        GITHUB_REPOSITORY: 'owner/repository',
        WAIT_SECONDS: String(seconds),
        PAUSE_SECONDS: '0',
      },
    });
    return { passed: result.status === 0, output: result.stdout + result.stderr };
  }

  it('passes when GitHub found nothing new', () => {
    expect(wait([check(GITHUB, 'success')]).passed).toBe(true);
    expect(readFileSync(path.join(root, 'asked'), 'utf8')).toBe(
      'api repos/owner/repository/commits/abc123/check-runs?check_name=CodeQL&per_page=100\n',
    );
  });

  it.each(['failure', 'neutral', 'skipped', 'cancelled', 'stale'])('fails on %s', (conclusion) => {
    const { passed, output } = wait([check(GITHUB, conclusion)]);
    expect(passed).toBe(false);
    expect(output).toContain(`CodeQL ended with: ${conclusion}`);
  });

  it('fails when only one of several checks succeeded', () => {
    const runs = ['success', 'failure'].map((conclusion) => ({
      app: { slug: GITHUB },
      conclusion,
    }));
    expect(wait([JSON.stringify({ check_runs: runs })]).output).toContain('failure success');
  });

  it('waits while the check is missing, unfinished or cannot be read', () => {
    const later = [
      '{"check_runs":[]}',
      check(GITHUB, null),
      'offline',
      'no JSON',
      check(GITHUB, 'success'),
    ];
    expect(wait(later).passed).toBe(true);
  });

  it.each([
    ['never comes', '{"check_runs":[]}', 'no check'],
    ['never ends', check(GITHUB, null), 'unfinished'],
    ['cannot be read', 'offline', 'unreadable'],
    ['belongs to another program', check('github-actions', 'success'), 'no check'],
  ])('fails when the check %s', (_, answer, reason) => {
    const { passed, output } = wait([answer], 0);
    expect(passed).toBe(false);
    expect(output).toContain(`(${reason})`);
  });
});

describe('the check of pinned actions', () => {
  let root: string;
  let upstream: Git;

  // Stands in for github.com, so that the test asks a real repository without the internet.
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'pins-'));
    const action = path.join(root, 'github', 'someone', 'action');
    mkdirSync(action, { recursive: true });
    mkdirSync(path.join(root, 'project', '.github', 'workflows'), { recursive: true });
    upstream = openGit(action);
    upstream('init', '--quiet', '--initial-branch=main');
    upstream('config', 'user.name', 'Test');
    upstream('config', 'user.email', 'test@example.invalid');
    upstream('config', 'commit.gpgsign', 'false');
    upstream('config', 'tag.gpgsign', 'false');
    upstream('commit', '--quiet', '--allow-empty', '--message', 'First');
    upstream('tag', 'v1.0.0');
    upstream('commit', '--quiet', '--allow-empty', '--message', 'Second');
    upstream('tag', '--annotate', '--message', 'Second', 'v2.0.0');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function commitOf(name: string): string {
    return upstream('rev-parse', `${name}^{commit}`).trim();
  }

  function look(...uses: readonly string[]) {
    const lines = uses.map((action) => `      - uses: ${action}\n`).join('');
    writeFileSync(path.join(root, 'project', '.github', 'workflows', 'ci.yml'), lines);
    const result = spawnSync(path.join(SCRIPTS, 'check-pins.sh'), {
      cwd: path.join(root, 'project'),
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `url.${path.join(root, 'github')}/.insteadOf`,
        GIT_CONFIG_VALUE_0: 'https://github.com/',
      },
    });
    return { passed: result.status === 0, output: result.stdout + result.stderr };
  }

  it('passes when every commit is the version written beside it', () => {
    const pins = ['v1.0.0', 'v2.0.0'].map((tag) => `someone/action@${commitOf(tag)} # ${tag}`);
    const { passed, output } = look(...pins);
    expect(passed).toBe(true);
    expect(output).toContain('ok    someone/action v1.0.0');
    expect(output).toContain('ok    someone/action v2.0.0');
  });

  it('fails when a commit is another version', () => {
    const { passed, output } = look(
      `someone/action@${commitOf('v1.0.0')} # v1.0.0`,
      `someone/action/part@${commitOf('v1.0.0')} # v2.0.0`,
    );
    expect(passed).toBe(false);
    expect(output).toContain(`WRONG someone/action v2.0.0 is ${commitOf('v2.0.0')}`);
  });

  it('fails when the version does not exist', () => {
    const { passed, output } = look(`someone/action@${commitOf('v1.0.0')} # v9.0.0`);
    expect(passed).toBe(false);
    expect(output).toContain('WRONG someone/action v9.0.0 is missing');
  });

  it('fails when the action cannot be asked, or nothing is pinned', () => {
    expect(look(`nobody/action@${commitOf('v1.0.0')} # v1.0.0`).passed).toBe(false);
    expect(look('./.github/actions/setup').passed).toBe(false);
  });
});
