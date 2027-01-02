import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pretendedPrograms } from './programs.ts';

const OPENS = '01234-56789-abcde-f0123-45678-9abcd-ef012-34567';
const TYPED = 'typed-by-hand';
const MADE = 'made-by-them';

let programs: ReturnType<typeof pretendedPrograms>;

beforeEach(() => {
  programs = pretendedPrograms();
  programs.pretend('openssl', `echo ${OPENS.replaceAll('-', '')}`);
  programs.pretend('sleep');
  programs.pretend(
    'rodnapamet/tofu-1.13.13/tofu',
    `case "$*" in
      *'output -raw place') echo 'https://s3.example.invalid here a-project-copies' ;;
      *'output -json copier') echo '{"application_id":"the-copier","default_project_id":"copies"}' ;;
      *apply) echo "with $SCW_ACCESS_KEY $TF_VAR_project $TF_VAR_keeper $SCW_DEFAULT_ORGANIZATION_ID" >> "$NOTED" ;;
    esac`,
  );
});

afterEach(() => {
  programs.remove();
});

/** What Google keeps already. What is saved comes through a pipe, so the pretended program writes it down. */
function google(...known: string[]) {
  programs.pretend(
    'gcloud',
    `case "$*" in
      *'versions add'*) echo "saved $4 $(cat)" >> "$NOTED" ;;
      'secrets versions describe latest --secret='*)
        secret=\${5#*=} && [[ ' ${known.join(' ')} ' == *" $secret "* ]] ;;
    esac`,
  );
}

/** What Scaleway answers, as the number of the answer and the version where there is one. */
function scaleway({ person = true, put = '200 v1', removedForGood = '403', removed = '204' } = {}) {
  programs.pretend(
    'curl',
    `signed=$(cat)
    case "$*" in
      *' https://api.scaleway.com/'*) [[ $signed == 'header = "X-Auth-Token: ${TYPED}"' ]] || exit 22 ;;
      *) [[ $signed == 'user = "SCWMADE:${MADE}"' ]] || exit 22 ;;
    esac
    case "$*" in
      *'--request DELETE '*/api-keys/SCWMADE) ;;
      *' --data '*/api-keys) echo '${JSON.stringify({ access_key: 'SCWMADE', secret_key: MADE })}' ;;
      */api-keys/SCWOWN) echo '{"${person ? 'user' : 'application'}_id":"the-keeper","default_project_id":"first"}' ;;
      */users/the-keeper) echo '{"organization_id":"ours"}' ;;
      *'--request PUT '*' https://s3.example.invalid/a-project-copies/done/trial') printf '%s' '${put}' ;;
      *'--request DELETE '*'/done/trial?versionId=v1') printf '%s' '${removedForGood}' ;;
      *'--request DELETE '*/done/trial) printf '%s' '${removed}' ;;
    esac`,
  );
}

/** The script goes on with google/up.sh, which has tests of its own. There it stops, as nobody can pay. */
async function make({ again = '', answers = ['SCWOWN', TYPED, OPENS, ''] } = {}) {
  const words = ['a-project', ...(again === '' ? [] : [again])];
  const ended = await programs.start('scaleway/up.sh', words, {}, answers.join('\n'));
  return {
    ...ended,
    saved: Object.fromEntries(
      ended.did
        .filter((step) => step.startsWith('saved '))
        .map((step) => step.split(' ').slice(1))
        .map(([name, ...value]) => [name, value.join(' ')]),
    ) as Record<string, string>,
  };
}

const STORE = `https://s3.example.invalid here a-project-copies SCWMADE ${MADE}`;

describe('making the place for the copies', () => {
  it('makes it in the name of whoever is asked, and saves two keys', async () => {
    google();
    scaleway();
    const { did, saved, complaint } = await make();

    expect(did).toContain('with SCWOWN a-project the-keeper ours');
    expect(saved).toEqual({ BACKUP_KEY: OPENS, BACKUP_STORE: STORE });
    // google/up.sh looks for the second one, so it comes last.
    expect(Object.keys(saved)).toEqual(['BACKUP_KEY', 'BACKUP_STORE']);
    expect(complaint).toContain('Google needs a way to pay first');
  });

  it('remembers what it makes beside what the site is made of', async () => {
    google();
    scaleway();
    const { did } = await make();

    expect(did.find((step) => step.startsWith('tofu ') && step.includes(' init '))).toBe(
      'tofu -chdir=../scaleway init -input=false -reconfigure -lockfile=readonly -backend-config=bucket=a-project-state',
    );
  });

  it('never shows a key to the list of programs', async () => {
    google();
    scaleway();
    const { did, output, complaint } = await make();

    const started = did.filter((step) => !step.startsWith('saved '));
    for (const key of [TYPED, MADE, OPENS]) expect(started.join('\n')).not.toContain(key);
    for (const key of [TYPED, MADE]) expect(output + complaint).not.toContain(key);
  });

  it('waits until the key that opens the copies has been written down without a mistake', async () => {
    google();
    scaleway();
    const wrong = OPENS.replace('0', '1');
    const { saved } = await make({ answers: ['SCWOWN', TYPED, wrong, '', OPENS, ''] });
    expect(saved['BACKUP_KEY']).toBe(OPENS);

    const { passed, saved: nothing } = await make({ answers: ['SCWOWN', TYPED, wrong, ''] });
    expect(passed).toBe(false);
    expect(nothing).toEqual({});
  });

  it('keeps both keys if it is run again', async () => {
    google('BACKUP_KEY', 'BACKUP_STORE');
    scaleway();
    const { did, saved } = await make({ answers: ['SCWOWN', TYPED, ''] });

    expect(did).toContain('with SCWOWN a-project the-keeper ours');
    expect(saved).toEqual({});
    expect(did.filter((step) => step.includes('--data'))).toEqual([]);
  });

  it('makes another key for the copier when it is asked to, and says which one is over', async () => {
    google('BACKUP_KEY', 'BACKUP_STORE');
    scaleway();
    const { saved, output } = await make({ again: 'new', answers: ['SCWOWN', TYPED, ''] });

    expect(saved).toEqual({ BACKUP_STORE: STORE });
    expect(output).toContain('all but SCWMADE');
  });
});

describe('what it refuses', () => {
  it.each([
    ['can not bring anything', { put: '403 ' }, 'can not bring anything: Scaleway says 403'],
    ['brings it without keeping versions', { put: '200 ' }, 'Scaleway says 200'],
    [
      'could destroy older versions',
      { removedForGood: '204' },
      'older version, but Scaleway says 204',
    ],
    ['can not put anything away', { removed: '403' }, 'can not put anything away'],
  ])('a new key that %s, and deletes it', async (_, answer, sentence) => {
    google('BACKUP_KEY');
    scaleway(answer);
    const { passed, saved, complaint, did } = await make({ answers: ['SCWOWN', TYPED, ''] });

    expect(passed).toBe(false);
    expect(complaint).toContain(sentence);
    expect(saved).toEqual({});
    expect(did.at(-1)).toMatch(/^curl .*--request DELETE .*\/api-keys\/SCWMADE$/u);
  });

  it('a project without a site', async () => {
    programs.pretend('gcloud', 'exit 1');
    const { complaint, did } = await make();

    expect(complaint).toContain('There is no site in a-project yet');
    expect(did).toHaveLength(1);
  });

  it('a key that Scaleway does not know', async () => {
    google();
    scaleway();
    const { complaint, saved } = await make({ answers: ['SCWOWN', 'mistyped', ''] });

    expect(complaint).toContain('Scaleway does not accept this key');
    expect(saved).toEqual({});
  });

  it('the key of a program', async () => {
    google();
    scaleway({ person: false });
    const { complaint, did } = await make();

    expect(complaint).toContain('This key belongs to a program');
    expect(did.filter((step) => step.startsWith('tofu '))).toEqual([]);
  });
});
