import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPTS = path.join(import.meta.dirname, '../../../deploy');

/** An empty folder in which programs are pretended, so that nothing leaves this computer. */
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'deploy-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true });
});

/** Writes a program that notes how it was started, and then does what `script` says. */
function pretend(name: string, script = '') {
  const file = path.join(folder, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    file,
    `#!/usr/bin/env bash\necho "${path.basename(name)} $*" >> "$NOTED"\n${script}\n`,
  );
  chmodSync(file, 0o755);
}

function start(script: string, project: string, input = '') {
  const noted = path.join(folder, 'noted');
  writeFileSync(noted, '');
  const result = spawnSync(path.join(SCRIPTS, script), [project], {
    encoding: 'utf8',
    input,
    env: {
      ...process.env,
      PATH: `${folder}:${process.env['PATH'] ?? ''}`,
      NOTED: noted,
      XDG_CACHE_HOME: folder,
    },
  });
  return {
    passed: result.status === 0,
    output: result.stdout,
    complaint: result.stderr,
    did: readFileSync(noted, 'utf8').trim().split('\n'),
  };
}

const version = () =>
  spawnSync(path.join(SCRIPTS, 'version.sh'), { encoding: 'utf8' }).stdout.trim();

it('names a version after the time and the number of its last change', () => {
  expect(version()).toMatch(/^\d{4}-\d{2}-\d{2}\.\d{4}\.[0-9a-f]{7,}$/u);
});

describe('bringing a version to the test site', () => {
  const steps = (did: string[]) =>
    did.filter((step) => step.startsWith('gcloud run')).map((step) => step.split(' ')[3]);

  beforeEach(() => {
    pretend('docker');
    pretend('gcloud', '[[ $* != *"services describe"* ]] || echo https://site.invalid');
    pretend('curl', `echo '{"status":"ok","version":"${version()}"}'`);
  });

  it('sets up the tables first, then changes the site, and asks it for its version', () => {
    const { passed, output, did } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(true);
    expect(output).toContain(`The test site now shows ${version()}.`);
    expect(steps(did)).toEqual(['update', 'execute', 'update', 'describe']);
    expect(did.filter((step) => step.includes(`images/worker:${version()}`))).toHaveLength(2);
    expect(did.filter((step) => step.includes(`images/site:${version()}`))).toHaveLength(2);
  });

  it('leaves the site as it was when the tables cannot be set up', () => {
    pretend('gcloud', '[[ $* != *"jobs execute"* ]]');
    const { passed, did } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(false);
    expect(steps(did)).toEqual(['update', 'execute']);
  });

  it('fails when the site still shows another version', () => {
    pretend('curl', `echo '{"status":"ok","version":"2026-01-01.0000.0000000"}'`);
    const { passed, complaint } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(false);
    expect(complaint).toContain(`should answer with ${version()}`);
  });
});

describe('making the test site', () => {
  /** What Google knows already. */
  function google({ project = false, bill = false, bucket = false, accounts = ['0A-0B-0C'] }) {
    pretend(
      'gcloud',
      `case "$*" in
        'projects describe'*) ${String(project)} ;;
        'billing projects describe'*) ${bill ? 'echo True' : 'echo False'} ;;
        'billing accounts list'*) printf '%s\\n' ${accounts.join(' ')} ;;
        'storage buckets describe'*) ${String(bucket)} ;;
      esac`,
    );
  }

  const made = (did: string[]) =>
    did.filter((step) => / (?:create|link|apply|enable)\b/u.test(step));

  beforeEach(() => {
    const [, tofu] = /^version=(.+)$/mu.exec(
      readFileSync(path.join(SCRIPTS, 'google/tofu.sh'), 'utf8'),
    ) ?? ['', ''];
    pretend(`rodnapamet/tofu-${tofu}/tofu`, '[[ $1 != output ]] || echo "the $3"');
  });

  it('makes everything that is missing, and says what is left to do', () => {
    google({});
    const { passed, output, did } = start('google/up.sh', 'a-project', 'yes\nyes\n');

    expect(passed).toBe(true);
    expect(made(did)).toEqual([
      expect.stringContaining('gcloud projects create a-project'),
      expect.stringContaining('gcloud billing projects link a-project --billing-account=0A-0B-0C'),
      expect.stringContaining('gcloud services enable --project=a-project'),
      expect.stringContaining('gcloud storage buckets create gs://a-project-state'),
      'tofu apply',
    ]);
    expect(did).toContainEqual(expect.stringContaining('-backend-config=bucket=a-project-state'));
    expect(output).toContain('Value:  the for_github');
  });

  it('only looks for changes when everything is there', () => {
    google({ project: true, bill: true, bucket: true });
    const { passed, did } = start('google/up.sh', 'a-project');

    expect(passed).toBe(true);
    expect(made(did)).toEqual([expect.stringContaining('services enable'), 'tofu apply']);
  });

  it.each([
    ['a project', '', 'no\n'],
    ['a bill', 'yes\n', 'no\n'],
  ])('does not make %s without a yes', (_what, before, answer) => {
    google({});
    const { passed, did } = start('google/up.sh', 'a-project', before + answer);

    expect(passed).toBe(false);
    expect(made(did)).toHaveLength(before ? 1 : 0);
  });

  it.each([
    [[], 'needs a way to pay'],
    [['0A-0B-0C', '1A-1B-1C'], 'Several accounts can pay'],
  ])('stops when it cannot know who pays: %j', (accounts, reason) => {
    google({ project: true, accounts });
    const { passed, complaint, did } = start('google/up.sh', 'a-project', 'yes\n');

    expect(passed).toBe(false);
    expect(complaint).toContain(reason);
    expect(made(did)).toEqual([]);
  });

  it.each(['', 'short', 'With-Capitals', '-dash-first'])('refuses the name %j', (name) => {
    google({});
    expect(start('google/up.sh', name)).toMatchObject({ passed: false, did: [''] });
  });
});
