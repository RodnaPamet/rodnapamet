import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GREETING, PASSWORD, PretendedGoogle, type Fault } from './pretended-google.ts';
import { pretendedPrograms, SCRIPTS } from './programs.ts';

const FIRST = '2027-01-01.0800.aaaaaaa';
const OLD = '2027-01-02.0800.bbbbbbb';
const NEW = '2027-01-03.0800.ccccccc';

let programs: ReturnType<typeof pretendedPrograms>;
let google: PretendedGoogle;

beforeEach(async () => {
  programs = pretendedPrograms();
  google = new PretendedGoogle();
  await google.open();
  programs.pretend('gcloud', google.program);
  programs.pretend('docker');
  // Waiting for a site that will never be ready takes half a minute.
  programs.pretend('sleep');
});

afterEach(() => {
  google.close();
  programs.remove();
});

const version = () =>
  spawnSync(path.join(SCRIPTS, 'version.sh'), { encoding: 'utf8' }).stdout.trim();

describe('trying a site', () => {
  const smoke = () =>
    programs.start('smoke.sh', [google.address, NEW], {
      STAGING_PASSWORD: google.hasPassword ? PASSWORD : '',
    });

  it.each([true, false])(
    'is content with a site that lacks nothing (password: %s)',
    async (has) => {
      google.show(NEW).hasPassword = has;

      expect(await smoke()).toMatchObject({ passed: true, complaint: '' });
    },
  );

  it.each<[Fault, string]>([
    ['not ready', 'is not ready'],
    ['deaf', 'is not ready'],
    ['another version', `should show ${NEW}, but says`],
    ['open', 'open without its password'],
    ['no Bulgarian', 'page in Bulgarian is missing'],
    ['no English', 'page in English is missing'],
    ['scripts unnamed', 'does not name its own scripts'],
    ['scripts lost', 'should be a script, but is text/html'],
    ['pictures whole', 'cannot shrink a picture'],
  ])('notices when a site is wrong: %s', async (fault, words) => {
    google.show(NEW).faults.set(NEW, fault);
    const { passed, complaint } = await smoke();

    expect(passed).toBe(false);
    expect(complaint).toContain(words);
  });
});

describe('showing a newer version', () => {
  const show = (what = NEW) => programs.start('google/show.sh', ['a-project', what]);

  it('lets a tenth of the visitors see it first, and then everybody', async () => {
    google.show(OLD).worker = OLD;
    const { passed, output } = await show();

    expect(passed).toBe(true);
    expect(output).toContain(`shows ${NEW} and has passed its test.`);
    expect(google.changes).toEqual([
      `start ${NEW}`,
      `worker ${NEW}`,
      `show ${NEW} to 10, ${OLD} to 90`,
      `show ${NEW} to 100`,
    ]);
  });

  it('begins with the page that Google shows before there is a version of ours', async () => {
    const { passed } = await show();

    expect(passed).toBe(true);
    expect(google.changes).toEqual([
      `start ${NEW}`,
      `show ${NEW} to 10, greeting to 90`,
      `show ${NEW} to 100`,
    ]);
    expect((await show('before')).complaint).toContain('No version was shown before this one');
  });

  it.each<[Fault, string]>([
    ['deaf', 'did not answer a visitor'],
    ['another version', 'does not answer'],
    ['pictures whole', 'has failed its test'],
  ])('shows everybody the old one again when something is wrong: %s', async (fault, words) => {
    google.show(OLD).faults.set(NEW, fault);
    const { passed, complaint } = await show();

    expect(passed).toBe(false);
    expect(complaint).toContain(words);
    expect(complaint).toContain(`Visitors see ${OLD}.`);
    expect(google.seen).toEqual({ [OLD]: 100 });
  });

  it('changes nothing when the new one does not even start', async () => {
    google.show(OLD).refused = 'run services update site';

    expect((await show()).passed).toBe(false);
    expect(google.changes).toEqual([]);
  });

  it('comes to the front door of the real site by its number, as its name may lead elsewhere', async () => {
    google.show(OLD).hasPassword = false;
    google.address = 'https://www.example.invalid';
    google.front = '203.0.113.7';
    programs.pretend('gcloud', google.program.replace('exec curl', 'exec /usr/bin/curl'));
    programs.pretend(
      'curl',
      `[[ " $* " == *' --resolve www.example.invalid:443:203.0.113.7 '* ]] || exit 6
      exec /usr/bin/curl "\${@/https:\\/\\/www.example.invalid/${google.local}}"`,
    );

    expect(await show()).toMatchObject({ passed: true, complaint: '' });
    expect(google.seen).toEqual({ [NEW]: 100 });
  });

  it.each(['latest', '2027-01-03', `${NEW} --set-env-vars=A=b`])(
    'refuses the name %j',
    async (name) => {
      google.show(OLD);
      const { passed, complaint } = await show(name);

      expect(passed).toBe(false);
      expect(complaint).toContain('is no version');
      expect(google.changes).toEqual([]);
    },
  );

  it('shows the same one again when its settings have changed, and only then', async () => {
    google.show(OLD);
    expect(await show('again')).toMatchObject({ passed: true });
    expect(google.changes).toEqual([]);

    const [seen] = Object.keys(google.traffic);
    google.show(OLD).traffic = { [seen ?? '']: 100 };
    expect(await show('again')).toMatchObject({ passed: true });
    expect(google.changes).toHaveLength(2);
    expect(Object.keys(google.traffic)).toEqual([google.revisions.at(-1)?.name]);
  });

  it('starts everything anew when it is given the name of the one that is shown, for a new key', async () => {
    google.show(OLD).worker = OLD;

    expect(await show(OLD)).toMatchObject({ passed: true });
    expect(google.changes.slice(0, 2)).toEqual([`start ${OLD}`, `worker ${OLD}`]);
    expect(Object.keys(google.traffic)).toEqual([google.revisions.at(-1)?.name]);
  });
});

describe('closing the site for a while', () => {
  const show = (what: string) => programs.start('google/show.sh', ['a-project', what]);
  const starts = () => google.changes.filter((change) => change.startsWith('start'));

  beforeEach(() => {
    google.show(OLD).worker = OLD;
  });

  it.each([
    ['the test site', true],
    ['the real site', false],
  ])(
    'shows everybody at once that %s is closed, and says how to come in',
    async (_, hasPassword) => {
      google.hasPassword = hasPassword;
      const { passed, output, complaint } = await show('closed');

      expect({ passed, complaint }).toEqual({ passed: true, complaint: '' });
      expect(google.isClosed).toBe(true);
      expect(google.changes).toEqual([`start ${OLD}`, `show ${OLD} to 100`]);
      expect(output).toContain(`${google.address}/enter`);
      expect(output).toContain('--secret=CLOSED_PASSWORD --project=a-project');
    },
  );

  it('opens it again, and only if it is well', async () => {
    google.hasPassword = false;
    await show('closed');
    google.faults.set(OLD, 'pictures whole');
    expect((await show('open')).passed).toBe(false);
    expect(google.isClosed).toBe(true);

    google.faults.clear();
    expect(await show('open')).toMatchObject({ passed: true, complaint: '' });
    expect(google.isClosed).toBe(false);
  });

  it('has nothing to do when it is so already', async () => {
    expect((await show('open')).output).toContain('is open already');
    await show('closed');
    google.changes.length = 0;

    const { passed, output } = await show('closed');
    expect(passed).toBe(true);
    expect(output).toContain('is closed already');
    expect(output).toContain('/enter');
    expect(google.changes).toEqual([]);
  });

  it('keeps it closed, whichever version comes meanwhile', async () => {
    await show('closed');
    expect(await show(NEW)).toMatchObject({ passed: true, complaint: '' });
    expect(google.seen).toEqual({ [NEW]: 100 });
    expect(google.isClosed).toBe(true);

    google.changes.length = 0;
    expect(await show('before')).toMatchObject({ passed: true, complaint: '' });
    expect(google.seen).toEqual({ [OLD]: 100 });
    expect(google.isClosed).toBe(true);
  });

  it('keeps it open when the version before was closed', async () => {
    await show('closed');
    await show('open');
    await show(NEW);
    google.before = google.revisions.find(({ closed }) => closed)?.name;
    google.changes.length = 0;

    expect(await show('before')).toMatchObject({ passed: true, complaint: '' });
    expect(starts()).toEqual([`start ${OLD}`]);
    expect(google.seen).toEqual({ [OLD]: 100 });
    expect(google.isClosed).toBe(false);
  });

  it('brings the first version to a site that begins closed', async () => {
    google.traffic = { 'site-1': 100 };
    google.revisions.splice(0, 2, { name: 'site-1', image: GREETING, closed: true });
    expect(await show(NEW)).toMatchObject({ passed: true, complaint: '' });
    expect(google.seen).toEqual({ [NEW]: 100 });
    expect(google.isClosed).toBe(true);
  });

  it('can not close the page that Google shows before there is a version of ours', async () => {
    google.traffic = { 'site-1': 100 };
    const { passed, complaint } = await show('closed');
    expect(passed).toBe(false);
    expect(complaint).toContain('There is no version of ours yet');
  });
});

describe('going back', () => {
  const show = (what: string) => programs.start('google/show.sh', ['a-project', what]);

  beforeEach(async () => {
    google.show(FIRST).show(OLD).worker = OLD;
    await show(NEW);
    google.changes.length = 0;
  });

  it('shows everybody the one before at once, even if the last one does not answer', async () => {
    google.faults.set(NEW, 'deaf');

    expect(await show('before')).toMatchObject({ passed: true, complaint: '' });
    expect(google.changes).toEqual([`show ${OLD} to 100`, `worker ${OLD}`]);
  });

  it('can go back further by name', async () => {
    await show('before');
    const { complaint } = await show('before');
    expect(complaint).toContain('Name an older version');
    google.changes.length = 0;

    expect(await show(FIRST)).toMatchObject({ passed: true });
    expect(google.changes).toEqual([`start ${FIRST}`, `show ${FIRST} to 100`, `worker ${FIRST}`]);
  });

  it('says when the older one is not well either, and leaves it there', async () => {
    google.faults.set(OLD, 'pictures whole');
    const { passed, complaint } = await show('before');

    expect(passed).toBe(false);
    expect(complaint).toContain(`Visitors see ${OLD}, but it has failed its test`);
    expect(google.seen).toEqual({ [OLD]: 100 });
  });
});

describe('bringing the version that is checked out', () => {
  const deploy = () => programs.start('google/deploy.sh', ['a-project']);

  it('sets up the tables first, and then shows the site', async () => {
    google.show(OLD);
    const { passed, did } = await deploy();
    const now = version();

    expect(passed).toBe(true);
    expect(google.changes[0]).toBe('run set-up');
    expect(google.seen).toEqual({ [now]: 100 });
    for (const image of ['site', 'worker', 'scanner', 'copier']) {
      const made = did.filter((step) => step.startsWith('docker buildx build'));
      expect(made.filter((step) => step.includes(`images/${image}:${now}`))).toHaveLength(1);
      expect(made.filter((step) => step.includes(`SITE_URL=${google.address} `))).toHaveLength(4);
    }
    expect(did.filter((step) => step.includes('a-project-public/'))).toEqual([]);
  });

  it('tries the places for files at the end', async () => {
    google.show(OLD).worker = OLD;
    google.jobs.add('trial');

    expect(await deploy()).toMatchObject({ passed: true });
    expect(google.changes[2]).toBe(`worker ${version()}`);
    expect(google.changes.at(-1)).toBe('run trial');
  });

  it('gives the new version to the copier, and does not start it', async () => {
    google.show(OLD);
    google.jobs.add('copier');
    const { passed, did } = await deploy();

    expect(passed).toBe(true);
    expect(google.changes).not.toContain('run copier');
    expect(did).toContainEqual(
      expect.stringMatching(
        new RegExp(
          `run jobs update copier .*--image=\\S+/a-project/images/copier:${version()} `,
          'u',
        ),
      ),
    );
  });

  it('leaves the site as it was when the tables cannot be set up', async () => {
    google.show(OLD).refused = 'run jobs execute';

    expect(await deploy()).toMatchObject({ passed: false });
    expect(google.seen).toEqual({ [OLD]: 100 });
  });

  it('gives the scripts of the real site to its front door before anybody needs them', async () => {
    google.show(OLD).refused = 'run services update-traffic';
    google.front = '203.0.113.7';
    programs.pretend('docker', '[[ $1 != create ]] || echo one');
    const { did } = await deploy();

    const carried = (step: string) =>
      /^docker (?:create|cp|rm)/u.test(step) || step.includes('rsync');
    expect(did.filter(carried)).toEqual([
      `docker create --platform linux/amd64 europe-west1-docker.pkg.dev/a-project/images/site:${version()}`,
      expect.stringContaining('docker cp one:/srv/apps/web/.next/static '),
      'docker rm one',
      expect.stringMatching(
        /rsync \S+\/static gs:\/\/a-project-public\/_next\/static .*--no-clobber/u,
      ),
    ]);
    expect(google.seen).toEqual({ [OLD]: 100 });
  });
});

describe('saying what the test site shows', () => {
  const tested = () => programs.start('tested.sh', [google.address]);

  it('names the change', async () => {
    google.show(version());

    expect(await tested()).toMatchObject({
      passed: true,
      output: `${version().split('.').at(-1) ?? ''}\n`,
    });
  });

  it.each([NEW, 'unknown'])('refuses a version that was never merged: %s', async (name) => {
    google.show(name);
    const { passed, complaint } = await tested();

    expect(passed).toBe(false);
    expect(complaint).toContain('was never merged');
  });
});
