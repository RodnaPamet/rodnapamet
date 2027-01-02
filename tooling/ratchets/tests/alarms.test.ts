import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pretendedPrograms, SCRIPTS } from './programs.ts';

interface Line {
  readonly logName: string;
  readonly resource: { readonly type: string; readonly labels: Record<string, string> };
  readonly entries: readonly { readonly insertId: string; readonly jsonPayload: object }[];
}

let programs: ReturnType<typeof pretendedPrograms>;

beforeEach(() => {
  programs = pretendedPrograms();
});

afterEach(() => {
  programs.remove();
});

describe('letting alarms ring on purpose', () => {
  const CERTIFICATE = {
    name: 'projects/a-project/alertPolicies/7',
    conditions: [{ name: 'one', conditionThreshold: { thresholdValue: 14, duration: '600s' } }],
  };
  const ALWAYS = { query: 'vector(1)', duration: '120s' };
  const COPY = {
    name: 'projects/a-project/alertPolicies/8',
    conditions: [
      { name: 'two', conditionPrometheusQueryLanguage: { query: 'copies < 1', duration: '7200s' } },
    ],
  };
  const SITE =
    'https://run.googleapis.com/v2/projects/a-project/locations/europe-west1/services/site';

  function google({
    isReal = false,
    hasWorker = true,
    hasCopier = true,
    alarms = [CERTIFICATE],
    refused = 'nothing',
  } = {}) {
    const site = { metadata: { annotations: isReal ? { 'rodnapamet.bg/front': 'site-1' } : {} } };
    programs.pretend(
      'gcloud',
      `case "$*" in
        'run services describe site '*) echo '${JSON.stringify(site)}' ;;
        'run worker-pools describe worker '*) ${String(hasWorker)} ;;
        'run jobs describe copier '*) ${String(hasCopier)} ;;
        'auth print-access-token') echo a-key ;;
        'monitoring policies list '*'"The safety copy is late"') echo '${JSON.stringify([COPY])}' ;;
        'monitoring policies list '*) echo '${JSON.stringify(alarms)}' ;;
      esac`,
    );
    // Notes what it was asked, on one line, and never takes the key for a word of its own command.
    programs.pretend(
      'curl',
      `asked=$(jq --compact-output --sort-keys .)
      echo "asked $asked" >> "$NOTED"
      [[ $asked != *${refused}* ]]`,
    );
  }

  async function ring(words: string[], input = '\n') {
    const { did, ...end } = await programs.start(
      'google/alarm.sh',
      ['a-project', ...words],
      {},
      input,
    );
    const asked = did.flatMap((step, at) => {
      const [, method, address] = /^curl .*--request ([A-Z]+) .* (https:\S+)$/u.exec(step) ?? [];
      if (!method || !address) return [];
      const body: unknown = JSON.parse((did[at + 1] ?? '').slice('asked '.length));
      return [{ method, address, body }];
    });
    const written = asked
      .filter(({ address }) => address === 'https://logging.googleapis.com/v2/entries:write')
      .map(({ body }) => body as Line);
    return { ...end, did, asked, written };
  }

  it('writes lines that look as if the site had written them, and says that they are not real', async () => {
    google();
    const { passed, written } = await ring(['broken', 'writes']);

    expect(passed).toBe(true);
    expect(
      written.map(({ logName, resource, entries }) => [
        logName,
        resource,
        entries.length,
        entries[0]?.jsonPayload,
      ]),
    ).toEqual(
      [
        { route: 'GET /api/v1/trial', status: 500, milliseconds: 1, trial: true },
        { route: 'POST /api/v1/trial', status: 200, milliseconds: 4000, trial: true },
      ].map((line) => [
        'projects/a-project/logs/trial',
        {
          type: 'cloud_run_revision',
          labels: { project_id: 'a-project', location: 'europe-west1', service_name: 'site' },
        },
        200,
        line,
      ]),
    );
    // Google takes two lines with the same number for one.
    const numbers = written.flatMap(({ entries }) => entries.map(({ insertId }) => insertId));
    expect(new Set(numbers).size).toBe(400);
  });

  it('writes lines as if the worker had found something late', async () => {
    google();
    const { passed, output, written } = await ring(['letters', 'silence']);

    expect(passed).toBe(true);
    expect(
      written.map(({ resource, entries }) => [
        resource.type,
        entries.length,
        entries[0]?.jsonPayload,
      ]),
    ).toEqual([
      ['cloud_run_worker_pool', 20, { task: 'watch', late: 'letters', trial: true }],
      ['cloud_run_worker_pool', 1, { task: 'watch', outcome: 'done', trial: true }],
    ]);
    expect(output).toContain('deploy/google/worker.sh a-project off');
  });

  it('uses only names that the programs really write down', async () => {
    google();
    const { written } = await ring(['all']);
    const names = written.flatMap(({ entries }) => Object.keys(entries[0]?.jsonPayload ?? {}));
    const log = readFileSync(path.join(SCRIPTS, '../packages/core/src/log.ts'), 'utf8');
    const known = [...log.matchAll(/^ {2}readonly (\w+)\?: /gmu)].map(([, name]) => name);

    expect(known).toContain('milliseconds');
    expect(new Set(names)).toEqual(
      new Set(['route', 'page', 'status', 'milliseconds', 'task', 'outcome', 'late', 'trial']),
    );
    expect(known).toEqual(
      expect.arrayContaining([...new Set(names)].filter((name) => name !== 'trial')),
    );
  });

  it('closes the site to everybody outside, and opens it again', async () => {
    google();
    const { passed, asked } = await ring(['down']);

    expect(passed).toBe(true);
    expect(asked).toEqual(
      ['INTERNAL_ONLY', 'ALL'].map((who) => ({
        method: 'PATCH',
        address: `${SITE}?updateMask=ingress`,
        body: { ingress: `INGRESS_TRAFFIC_${who}` },
      })),
    );
  });

  it('asks for a certificate that lasts longer than any, and then for the usual one', async () => {
    google();
    const { passed, asked } = await ring(['certificate']);

    expect(passed).toBe(true);
    expect(asked).toEqual(
      [1000, 14].map((thresholdValue) => ({
        method: 'PATCH',
        address:
          'https://monitoring.googleapis.com/v3/projects/a-project/alertPolicies/7?updateMask=conditions',
        body: {
          conditions: [{ name: 'one', conditionThreshold: { thresholdValue, duration: '600s' } }],
        },
      })),
    );
  });

  it('expects a copy that can not have come, and then what it expected before', async () => {
    google();
    const { passed, asked } = await ring(['copy']);

    expect(passed).toBe(true);
    expect(asked.map(({ address, body }) => [address, body])).toEqual(
      [ALWAYS, COPY.conditions[0]?.conditionPrometheusQueryLanguage].map((when) => [
        'https://monitoring.googleapis.com/v3/projects/a-project/alertPolicies/8?updateMask=conditions',
        { conditions: [{ name: 'two', conditionPrometheusQueryLanguage: when }] },
      ]),
    );
  });

  it('puts back what it has changed when something later goes wrong', async () => {
    google({ alarms: [] });
    const { passed, complaint, asked } = await ring(['down', 'certificate']);

    expect(passed).toBe(false);
    expect(complaint).toContain('This site has no such alarm yet.');
    expect(asked.at(-1)?.body).toEqual({ ingress: 'INGRESS_TRAFFIC_ALL' });
  });

  it('says how to put it back when Google refuses', async () => {
    google({ refused: 'TRAFFIC_ALL' });
    const { complaint } = await ring(['down']);

    expect(complaint).toContain(
      'This did not work: open ALL. deploy/google/up.sh a-project does it as well.',
    );
  });

  it('tries on a site without other programs only what is about the site', async () => {
    google({ hasWorker: false, hasCopier: false });
    const { passed, output, asked, written } = await ring(['all']);

    expect(passed).toBe(true);
    expect(output).toContain('This site has no worker yet');
    expect(asked.some(({ address }) => address.includes('alertPolicies/8'))).toBe(false);
    expect(new Set(written.map(({ resource }) => resource.type))).toEqual(
      new Set(['cloud_run_revision']),
    );
  });

  it.each(['uploads', 'copy'])('does not try %s where nothing could be late', async (alarm) => {
    google({ hasWorker: false, hasCopier: false });
    expect(await ring([alarm])).toMatchObject({
      passed: false,
      complaint: `The alarm "${alarm}" is about a program that this site does not have yet.\n`,
      asked: [],
    });
  });

  it.each([
    ['the real site', { isReal: true }, ['all'], 'This is the real site.'],
    ['an alarm that does not exist', {}, ['broken', 'fire'], 'There is no alarm "fire".'],
    ['no alarm at all', {}, [], 'Name an alarm behind the project'],
  ])('leaves %s alone', async (_what, known, words, complaint) => {
    google(known);
    const answer = await ring(words);

    expect(answer).toMatchObject({ passed: false, asked: [] });
    expect(answer.complaint).toContain(complaint);
  });
});

describe('asking the worker of a site', () => {
  const LINES = [
    { textPayload: 'letters 17  message.sent 5, 12 attempts' },
    { jsonPayload: { task: 'x' } },
  ];

  /** It ends the second time that somebody looks. */
  function google(end: 'True' | 'False') {
    programs.pretend(
      'gcloud',
      `seen=$(grep -c 'executions describe' "$NOTED")
      case "$*" in
        'run jobs execute trial '*) echo trial-abc ;;
        'run jobs executions describe trial-abc '*)
          [[ $seen -lt 2 ]] && state=Unknown || state=${end}
          echo "{\\"status\\": {\\"conditions\\": [{\\"type\\": \\"Started\\", \\"status\\": \\"True\\"}, {\\"type\\": \\"Completed\\", \\"status\\": \\"$state\\"}]}}"
          ;;
        'logging read '*) echo '${JSON.stringify(LINES)}' ;;
      esac`,
    );
  }
  const ask = (...words: string[]) =>
    programs.start('google/ask.sh', ['a-project', ...words], { PAUSE: '0' });

  it('hands over the words as one command, waits, and shows the answer', async () => {
    google('True');
    const { passed, output, did } = await ask('replay', 'letters', '17');

    expect(passed).toBe(true);
    expect(did[0]).toContain('execute trial --args=replay letters 17 --async');
    expect(did.filter((step) => step.includes('executions describe'))).toHaveLength(2);
    expect(output).toBe('letters 17  message.sent 5, 12 attempts\n{"task":"x"}\n');
  });

  it('shows the answer also when the command did not work, and then fails', async () => {
    google('False');
    const { passed, output } = await ask('replay', 'letters', '18');

    expect(passed).toBe(false);
    expect(output).toContain('letters 17');
  });

  it.each([
    ['nothing', [], 'for example "failures"'],
    ['for what needs a folder', ['old-accounts', 'users.json'], 'needs a folder'],
    ['for a second worker', ['work'], 'deploy/google/worker.sh'],
    ['about a member, whose address Google would keep', ['sign-out', 'ana@example.org'], 'Only'],
  ])('does not ask %s', async (_what, words, why) => {
    google('True');
    const { passed, complaint, did } = await ask(...words);

    expect(passed).toBe(false);
    expect(complaint).toContain(why);
    expect(did).toEqual(['']);
  });
});
