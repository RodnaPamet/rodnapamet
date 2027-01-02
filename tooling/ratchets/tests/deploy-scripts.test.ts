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

function start(script: string, project: string, input = '', ...more: string[]) {
  const noted = path.join(folder, 'noted');
  writeFileSync(noted, '');
  const result = spawnSync(path.join(SCRIPTS, script), [project, ...more], {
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
    did
      .filter((step) => step.startsWith('gcloud run'))
      .map((step) => step.split(' ').slice(3, 5))
      .map(([act, what = '']) => (what.startsWith('--') ? act : `${act ?? ''} ${what}`));

  beforeEach(() => {
    pretend('docker');
    pretend('gcloud');
    pretend('curl', `echo '{"status":"ok","version":"${version()}"}'`);
  });

  it('sets up the tables first, then changes the site, and asks it for its version', () => {
    const { passed, output, did } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(true);
    expect(output).toContain(`The test site now shows ${version()}.`);
    expect(steps(did)).toEqual(['update set-up', 'execute set-up', 'list', 'update site']);
    for (const image of ['site', 'worker', 'scanner']) {
      const made = did.filter((step) => step.includes(`docker buildx build`));
      expect(made.filter((step) => step.includes(`images/${image}:${version()}`))).toHaveLength(1);
    }
  });

  it('changes the worker before the site, and tries it at the end', () => {
    pretend('gcloud', '[[ $* != *"worker-pools list"* ]] || echo worker');
    const { passed, did } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(true);
    expect(steps(did)).toEqual([
      'update set-up',
      'execute set-up',
      'list',
      'update worker',
      'update site',
      'update trial',
      'execute trial',
    ]);
  });

  it('leaves the site as it was when the tables cannot be set up', () => {
    pretend('gcloud', '[[ $* != *"jobs execute"* ]]');
    const { passed, did } = start('google/deploy.sh', 'a-project');

    expect(passed).toBe(false);
    expect(steps(did)).toEqual(['update set-up', 'execute set-up']);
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
  function google({
    project = false,
    bill = false,
    bucket = false,
    letters = false,
    scanner = false,
    accounts = ['0A-0B-0C'],
  }) {
    pretend(
      'gcloud',
      `case "$*" in
        'projects describe'*) ${String(project)} ;;
        'billing projects describe'*) ${bill ? 'echo True' : 'echo False'} ;;
        'billing accounts list'*) printf '%s\\n' ${accounts.join(' ')} ;;
        'storage buckets describe'*) ${String(bucket)} ;;
        'secrets versions describe'*) ${String(letters)} ;;
        'run services describe'*) echo registry/images/site:1-version ;;
        'artifacts docker images describe'*) [[ $* == *"/scanner:1-version "* ]] && ${String(scanner)} ;;
      esac`,
    );
  }

  const made = (did: string[]) =>
    did.filter((step) => / (?:create|link|apply|enable)\b/u.test(step));

  beforeEach(() => {
    const [, tofu] = /^version=(.+)$/mu.exec(
      readFileSync(path.join(SCRIPTS, 'google/tofu.sh'), 'utf8'),
    ) ?? ['', ''];
    pretend(
      `rodnapamet/tofu-${tofu}/tofu`,
      `[[ $1 != output ]] || echo "the $3"
      [[ $1 != apply ]] || echo "worker \${TF_VAR_worker-none}" >> "$NOTED"`,
    );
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
    [
      'somebody sends letters and its program is there',
      { letters: true, scanner: true },
      '1-version',
    ],
    ['somebody sends letters, but no version has it yet', { letters: true }, 'none'],
    ['nobody sends letters', { scanner: true }, 'none'],
  ])('asks for the worker as it should when %s', (_what, known, worker) => {
    google({ project: true, bill: true, bucket: true, ...known });
    const { passed, output, did } = start('google/up.sh', 'a-project');

    expect(passed).toBe(true);
    expect(did).toContain(`worker ${worker}`);
    expect(output.includes('has to wait')).toBe('letters' in known && worker === 'none');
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

describe('asking who sends the letters', () => {
  const ANSWERS = ['mail.example.invalid', 'post@example.invalid', 'p@ss wörd', '', ''].join('\n');

  beforeEach(() => {
    // What is saved comes through a pipe, so the pretended program writes it down.
    pretend('gcloud', '[[ $* != *"versions add"* ]] || echo "saved $4 $(cat)" >> "$NOTED"');
    pretend('curl', 'cat > /dev/null');
  });

  /** The script goes on with up.sh, which has tests of its own. Here it stops, as nobody can pay. */
  const saved = (did: string[]) =>
    Object.fromEntries(
      did
        .filter((step) => step.startsWith('saved '))
        .map((step) => step.split(' ').slice(1))
        .map(([name, ...value]) => [name, value.join(' ')]),
    ) as Record<string, string>;

  it('saves the mailbox, with its password written as an address needs it', () => {
    const { did } = start('google/letters.sh', 'a-project', ANSWERS);
    const typed = 'p%40ss%20w%C3%B6rd';

    expect(saved(did)).toEqual({
      SMTP_URL: `smtps://post%40example.invalid:${typed}@mail.example.invalid`,
      MAIL_FROM: 'Родна Памет <post@example.invalid>',
      TEAM_MAILBOX: 'post@example.invalid',
      STAGING_SMS_MAILBOX: 'post@example.invalid',
    });
  });

  it('never shows the password to the list of programs', () => {
    const { did, output, complaint } = start('google/letters.sh', 'a-project', ANSWERS);

    expect(did.filter((step) => /^(?:gcloud|curl) .*rd/u.test(step))).toEqual([]);
    expect(output + complaint).not.toContain('rd@');
  });

  it('greets first where the number of the server asks for it', () => {
    const answers = ANSWERS.replace('.invalid\n', '.invalid:587\n');
    const { did } = start('google/letters.sh', 'a-project', answers);

    expect(saved(did)['SMTP_URL']).toMatch(/^smtp:.*:587$/u);
  });

  it.each([
    [67, 'does not accept this address and password'],
    [7, 'can not be reached with encryption (curl says 7)'],
  ])('saves nothing when the server answers %i', (answer, reason) => {
    pretend('curl', `cat > /dev/null; exit ${String(answer)}`);
    const { passed, complaint, did } = start('google/letters.sh', 'a-project', ANSWERS);

    expect(passed).toBe(false);
    expect(complaint).toContain(reason);
    expect(saved(did)).toEqual({});
  });

  it('asks for nothing when there is no test site yet', () => {
    pretend('gcloud', '[[ $* != "secrets describe"* ]]');
    const { passed, complaint } = start('google/letters.sh', 'a-project', ANSWERS);

    expect(passed).toBe(false);
    expect(complaint).toContain('There is no test site in a-project yet');
  });
});

describe('waking the worker', () => {
  beforeEach(() => {
    pretend('gcloud');
  });

  it.each([
    ['on', 1],
    ['off', 0],
  ])('%s', (word, instances) => {
    const { passed, did } = start('google/worker.sh', 'a-project', '', word);

    expect(passed).toBe(true);
    expect(did).toEqual([
      expect.stringContaining(
        `worker-pools update worker --instances=${String(instances)} --project=a-project`,
      ),
    ]);
  });

  it.each(['', 'maybe'])('changes nothing when it is told %j', (word) => {
    expect(start('google/worker.sh', 'a-project', '', word)).toMatchObject({
      passed: false,
      did: [''],
    });
  });
});
