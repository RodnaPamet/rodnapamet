import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PretendedGoogle } from './pretended-google.ts';
import { pretendedPrograms, SCRIPTS } from './programs.ts';

let programs: ReturnType<typeof pretendedPrograms>;

beforeEach(() => {
  programs = pretendedPrograms();
});

afterEach(() => {
  programs.remove();
});

const pretend = (name: string, script?: string) => {
  programs.pretend(name, script);
};
const start = (script: string, project: string, input?: string, ...more: string[]) =>
  programs.start(script, [project, ...more], {}, input);

it('names a version after the time and the number of its last change', () => {
  const { stdout } = spawnSync(path.join(SCRIPTS, 'version.sh'), { encoding: 'utf8' });
  expect(stdout.trim()).toMatch(/^\d{4}-\d{2}-\d{2}\.\d{4}\.[0-9a-f]{7,}$/u);
});

describe('making a site', () => {
  const SHOWN = '2027-01-02.0800.bbbbbbb';
  let site: PretendedGoogle;

  /** What Google knows already. */
  function google({
    project = false,
    bill = false,
    bucket = false,
    brought = [] as string[],
    images = [] as string[],
    accounts = ['0A-0B-0C'],
  }) {
    pretend(
      'gcloud',
      `case "$*" in
        'projects describe'*) ${String(project)} ;;
        'billing projects describe'*) ${bill ? 'echo True' : 'echo False'} ;;
        'billing accounts list'*) printf '%s\\n' ${accounts.join(' ')} ;;
        'storage buckets describe'*) ${String(bucket)} ;;
        'secrets versions describe latest --secret='*)
          secret=\${5#*=} && [[ ' ${brought.join(' ')} ' == *" $secret "* ]] ;;
        'artifacts docker images describe'*"/images/"*":${SHOWN} "*)
          image=\${5##*/} && [[ ' ${images.join(' ')} ' == *" \${image%%:*} "* ]] ;;
        'run '* | 'secrets versions access'*) ${site.program} ;;
        'config get-value account') echo signed-in@example.org ;;
      esac`,
    );
  }

  const made = (did: string[]) =>
    did.filter((step) => / (?:create|link|apply|enable)\b/u.test(step));

  /** What was made earlier is known to OpenTofu. */
  function tofu(held = {}) {
    const [, version] = /^version=(.+)$/mu.exec(
      readFileSync(path.join(SCRIPTS, 'google/tofu.sh'), 'utf8'),
    ) ?? ['', ''];
    pretend(
      `rodnapamet/tofu-${version}/tofu`,
      `case "$*" in
        'output -json') echo '${JSON.stringify(held)}' ;;
        'output -json '*) echo "[\\"one of the $3\\", \\"another\\"]" ;;
        'output -raw '*) echo "the $3" ;;
        apply*) echo "with worker=\${TF_VAR_worker:-none} copier=\${TF_VAR_copier:-none} domain=$TF_VAR_domain" >> "$NOTED"
          echo "telling $TF_VAR_alarms" >> "$NOTED"
          echo "closed: $TF_VAR_closed" >> "$NOTED" ;;
      esac`,
    );
  }

  beforeEach(async () => {
    tofu();
    site = new PretendedGoogle();
    await site.open();
  });

  afterEach(() => {
    site.close();
  });

  it('makes everything that is missing, and says what is left to do', async () => {
    google({});
    const { passed, output, did } = await start('google/up.sh', 'a-project', 'yes\nyes\n');

    expect(passed).toBe(true);
    expect(made(did)).toEqual([
      expect.stringContaining('gcloud projects create a-project'),
      expect.stringContaining('gcloud billing projects link a-project --billing-account=0A-0B-0C'),
      expect.stringContaining('gcloud services enable --project=a-project'),
      expect.stringContaining('gcloud storage buckets create gs://a-project-state'),
      'tofu apply',
    ]);
    expect(did).toContainEqual(expect.stringContaining('-backend-config=bucket=a-project-state'));
    expect(did).toContain('with worker=none copier=none domain=');
    expect(output).toContain('Name:   STAGING\n  Value:  the for_github');
  });

  it('only looks for changes when everything is there', async () => {
    google({ project: true, bill: true, bucket: true });
    const { passed, did } = await start('google/up.sh', 'a-project');

    expect(passed).toBe(true);
    expect(made(did)).toEqual([expect.stringContaining('services enable'), 'tofu apply']);
  });

  it.each([
    ['somebody sends letters', ['TEAM_MAILBOX'], ['scanner', 'copier'], SHOWN, 'none'],
    ['there is a second company', ['BACKUP_STORE'], ['scanner', 'copier'], 'none', SHOWN],
    ['there are both', ['TEAM_MAILBOX', 'BACKUP_STORE'], ['scanner', 'copier'], SHOWN, SHOWN],
    ['there are both, but no version has them yet', ['TEAM_MAILBOX', 'BACKUP_STORE'], [], '', ''],
    ['nobody has brought anything', [], ['scanner', 'copier'], 'none', 'none'],
  ])('asks for the programs as it should when %s', async (_what, brought, images, ...versions) => {
    site.show(SHOWN);
    google({ project: true, bill: true, bucket: true, brought, images });
    const { passed, complaint, did } = await start('google/up.sh', 'a-project');

    expect(passed).toBe(true);
    const [worker, copier] = versions.map((version) => version || 'none');
    expect(did).toContain(`with worker=${worker ?? ''} copier=${copier ?? ''} domain=`);
    const missing = [...complaint.matchAll(/no image "(\w+)"/gu)].map(([, image]) => image);
    expect(missing).toEqual(versions.includes('') ? ['scanner', 'copier'] : []);
  });

  it.each([
    ['whoever makes the site', {}, {}, 'signed-in@example.org'],
    [
      'the mailbox that was named before',
      { alarms: { value: 'before@example.org' } },
      {},
      'before@example.org',
    ],
    [
      'another mailbox',
      { alarms: { value: 'before@example.org' } },
      { ALARMS: 'new@example.org' },
      'new@example.org',
    ],
  ])('tells %s when something goes wrong', async (_who, held, settings, mailbox) => {
    tofu(held);
    google({ project: true, bill: true, bucket: true });
    const { passed, output, did } = await programs.start('google/up.sh', ['a-project'], settings);

    expect(passed).toBe(true);
    expect(did).toContain(`telling ${mailbox}`);
    expect(output).toContain(`Google writes to ${mailbox}.`);
  });

  it('shows the site again when its settings have changed', async () => {
    site.show(SHOWN).traffic = { 'site-1': 100 };
    site.show(SHOWN).traffic = { 'site-2': 100 };
    google({ project: true, bill: true, bucket: true });

    expect(await start('google/up.sh', 'a-project')).toMatchObject({ passed: true });
    expect(Object.keys(site.traffic)).toEqual(['site-3']);
  });

  it.each([
    ['an open site open', false],
    ['a closed site closed', true],
  ])('leaves %s', async (_what, closed) => {
    site.show(SHOWN, closed);
    // Google keeps the newest one too, which may have been started only to try it.
    const { traffic } = site;
    site.show(SHOWN, !closed).traffic = traffic;
    google({ project: true, bill: true, bucket: true });
    const { passed, did } = await start('google/up.sh', 'a-project');

    expect(passed).toBe(true);
    expect(did).toContain(`closed: ${String(closed)}`);
    expect(site.isClosed).toBe(closed);
  });

  describe('for visitors', () => {
    const held = { site: { value: 'https://www.example.org' } };

    it('says what has to be saved for its name, and when', async () => {
      google({ project: true, bill: true, bucket: true });
      const { passed, output, did } = await start(
        'google/up.sh',
        'a-project',
        '',
        'www.example.org',
      );

      expect(passed).toBe(true);
      expect(did).toContain('with worker=none copier=none domain=www.example.org');
      expect(did).toContainEqual(expect.stringMatching(/services enable .*certificatemanager/u));
      expect(output).toMatch(
        /certificate\.[^]*\n {2}one of the proofs\n {2}another\n[^]*on the day[^]*\n {2}one of the names\n/u,
      );
      expect(output).toContain('Name:   PRODUCTION\n  Value:  the for_github');
      expect(output).not.toContain('STAGING');
    });

    it('begins closed, until somebody has looked at it', async () => {
      site.refused = 'run services describe site';
      google({ project: true, bill: true });
      const { output, did } = await start('google/up.sh', 'a-project', 'yes\n', 'www.example.org');

      expect(did).toContain('closed: true');
      expect(output).toContain('deploy/google/show.sh a-project open');
    });

    it('needs the address only once', async () => {
      google({ project: true, bill: true, bucket: true });
      tofu(held);
      const { passed, did } = await start('google/up.sh', 'a-project');

      expect(passed).toBe(true);
      expect(did).toContain('with worker=none copier=none domain=www.example.org');
    });

    it.each([
      ['another real site', held],
      ['the test site', { site: { value: 'https://site-1.europe-west1.run.app' } }],
    ])('never turns %s into this one', async (_what, earlier) => {
      google({ project: true, bill: true, bucket: true });
      tofu(earlier);
      const { passed, complaint, did } = await start(
        'google/up.sh',
        'a-project',
        '',
        'www.example.com',
      );

      expect(passed).toBe(false);
      expect(complaint).toContain(`holds ${earlier.site.value} already`);
      expect(did.filter((step) => step.startsWith('tofu apply'))).toEqual([]);
    });

    it.each(['example.org', 'https://www.example.org', 'www.example', 'www.Example.org'])(
      'refuses the address %s',
      async (address) => {
        google({});
        expect(await start('google/up.sh', 'a-project', '', address)).toMatchObject({
          passed: false,
          did: [''],
        });
      },
    );
  });

  it.each([
    ['a project', '', 'no\n'],
    ['a bill', 'yes\n', 'no\n'],
  ])('does not make %s without a yes', async (_what, before, answer) => {
    google({});
    const { passed, did } = await start('google/up.sh', 'a-project', before + answer);

    expect(passed).toBe(false);
    expect(made(did)).toHaveLength(before ? 1 : 0);
  });

  it.each([
    [[], 'needs a way to pay'],
    [['0A-0B-0C', '1A-1B-1C'], 'Several accounts can pay'],
  ])('stops when it cannot know who pays: %j', async (accounts, reason) => {
    google({ project: true, accounts });
    const { passed, complaint, did } = await start('google/up.sh', 'a-project', 'yes\n');

    expect(passed).toBe(false);
    expect(complaint).toContain(reason);
    expect(made(did)).toEqual([]);
  });

  it.each(['', 'short', 'With-Capitals', '-dash-first'])('refuses the name %j', async (name) => {
    google({});
    expect(await start('google/up.sh', name)).toMatchObject({ passed: false, did: [''] });
  });
});

describe('asking who sends the letters', () => {
  const ANSWERS = ['mail.example.invalid', 'post@example.invalid', '', 'p@ss wörd', '', ''].join(
    '\n',
  );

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

  it('saves the mailbox, with its password written as an address needs it', async () => {
    const { did } = await start('google/letters.sh', 'a-project', ANSWERS);
    const typed = 'p%40ss%20w%C3%B6rd';

    expect(saved(did)).toEqual({
      SMTP_URL: `smtps://post%40example.invalid:${typed}@mail.example.invalid`,
      MAIL_FROM: 'Родна Памет <post@example.invalid>',
      TEAM_MAILBOX: 'post@example.invalid',
      STAGING_SMS_MAILBOX: 'post@example.invalid',
    });
  });

  it('signs in with another name, and sends the messages to the team elsewhere, when told so', async () => {
    const answers = [
      'mail.example.invalid',
      'post@example.invalid',
      'a name',
      'b',
      'team@example.invalid',
      '',
    ];
    const { did } = await start('google/letters.sh', 'a-project', answers.join('\n'));
    const typed = 'b';

    expect(saved(did)).toMatchObject({
      SMTP_URL: `smtps://a%20name:${typed}@mail.example.invalid`,
      MAIL_FROM: 'Родна Памет <post@example.invalid>',
      TEAM_MAILBOX: 'team@example.invalid',
    });
  });

  it('keeps no mailbox for telephone codes at the real site, which sends them to telephones', async () => {
    pretend(
      'gcloud',
      `[[ $* != *"versions add"* ]] || echo "saved $4 $(cat)" >> "$NOTED"
      [[ $* != 'secrets describe STAGING_'* ]]`,
    );
    const { did } = await start('google/letters.sh', 'a-project', ANSWERS);

    expect(Object.keys(saved(did))).toEqual(['SMTP_URL', 'MAIL_FROM', 'TEAM_MAILBOX']);
  });

  it('never shows the password to the list of programs', async () => {
    const { did, output, complaint } = await start('google/letters.sh', 'a-project', ANSWERS);

    expect(did.filter((step) => /^(?:gcloud|curl) .*rd/u.test(step))).toEqual([]);
    expect(output + complaint).not.toContain('rd@');
  });

  it('sends a letter on trial, which says what the mailbox should know about it', async () => {
    pretend('curl', 'cat > /dev/null; echo "letter $(tr "\\n" "|" < "${@: -1}")" >> "$NOTED"');
    const answers = ANSWERS.replace(/\n\n$/u, '\nteam@example.invalid\n');
    const { did } = await start('google/letters.sh', 'a-project', answers);

    expect(did.find((step) => step.startsWith('curl '))).toMatch(
      / --mail-from post@example\.invalid --mail-rcpt team@example\.invalid /u,
    );
    const letter = did.find((step) => step.startsWith('letter '));
    expect(letter).toMatch(
      /From: RodnaPamet <post@example\.invalid>\|To: team@example\.invalid\|/u,
    );
    expect(letter).toContain('SPF, DKIM and DMARC have to say PASS');
    expect(letter).toContain('the name example.invalid lacks a record');
  });

  it('sends another letter on trial with what it knows already, and changes nothing', async () => {
    const typed = 'p%40ss';
    pretend(
      'gcloud',
      `[[ $* != *--secret=SMTP_URL* ]] || echo 'smtps://post:${typed}@mail.example.invalid'
      [[ $* != *--secret=MAIL_FROM* ]] || echo 'Родна Памет <post@example.invalid>'`,
    );
    pretend('curl', 'echo "asked $(cat)" >> "$NOTED"');
    const { passed, did } = await programs.start('google/letters.sh', [
      'a-project',
      'reader@example.invalid',
    ]);

    expect(passed).toBe(true);
    expect(did).toContain(`asked url = "smtps://post:${typed}@mail.example.invalid"`);
    expect(did.find((step) => step.startsWith('curl '))).toMatch(
      / --mail-from post@example\.invalid --mail-rcpt reader@example\.invalid /u,
    );
    expect(did.filter((step) => /versions add|tofu/u.test(step))).toEqual([]);
  });

  it('greets first where the number of the server asks for it', async () => {
    const answers = ANSWERS.replace('.invalid\n', '.invalid:587\n');
    const { did } = await start('google/letters.sh', 'a-project', answers);

    expect(saved(did)['SMTP_URL']).toMatch(/^smtp:.*:587$/u);
  });

  it.each([
    [67, 'does not accept this address and password'],
    [55, 'takes no letter from post@example.invalid to post@example.invalid'],
    [7, 'can not be reached with encryption (curl says 7)'],
  ])('saves nothing when the server answers %i', async (answer, reason) => {
    pretend('curl', `cat > /dev/null; exit ${String(answer)}`);
    const { passed, complaint, did } = await start('google/letters.sh', 'a-project', ANSWERS);

    expect(passed).toBe(false);
    expect(complaint).toContain(reason);
    expect(saved(did)).toEqual({});
  });

  it('asks for nothing when there is no site yet', async () => {
    pretend('gcloud', '[[ $* != "secrets describe"* ]]');
    const { passed, complaint } = await start('google/letters.sh', 'a-project', ANSWERS);

    expect(passed).toBe(false);
    expect(complaint).toContain('There is no site in a-project yet');
  });
});

describe('waking the worker', () => {
  beforeEach(() => {
    pretend('gcloud');
  });

  it.each([
    ['on', 1],
    ['off', 0],
  ])('%s', async (word, instances) => {
    const { passed, did } = await start('google/worker.sh', 'a-project', '', word);

    expect(passed).toBe(true);
    expect(did).toEqual([
      expect.stringContaining(
        `worker-pools update worker --instances=${String(instances)} --project=a-project`,
      ),
    ]);
  });

  it.each(['', 'maybe'])('changes nothing when it is told %j', async (word) => {
    expect(await start('google/worker.sh', 'a-project', '', word)).toMatchObject({
      passed: false,
      did: [''],
    });
  });
});
