import { trace } from '@opentelemetry/api';
import type { ErrorCode } from '@rodnapamet/contracts';
import { whereItBroke, type Broken } from '@rodnapamet/domain';
import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { logLine, takeOverConsole, writeLog, type LogRecord } from '../src/log.ts';

const time = new Date('2027-03-01T08:00:00Z');
const read = (record: LogRecord): unknown => JSON.parse(logLine(record, time));

/** What must never be in the log. None of it belongs to anybody. */
const personal = fc.oneof(
  fc.constantFrom('Иван Примеров', 'Rosi Primerova', 'баба Роси', 'IVAN', 'Примерово'),
  fc
    .tuple(fc.stringMatching(/^[a-z]{3,10}$/u), fc.constantFrom('example.org', 'пример.бг'))
    .map((parts) => parts.join('@')),
  // Tokens, keys and passwords.
  fc.stringMatching(/^[A-Za-z0-9_-]{8,20}\d[A-Z][A-Za-z0-9_-]{8,20}$/u),
  fc.stringMatching(/^\+359 8[789]\d \d{3} \d{3}$/u),
  fc.stringMatching(/^[а-я]{2,8}( [а-я]{2,8}){2,6}\.$/u),
);

describe('a line in the log', () => {
  it('has what our own code says about its work', () => {
    const record: Required<LogRecord> = {
      requestId: '0197b6a0-1c2d-7e3f-8a4b-5c6d7e8f9a0b',
      route: 'GET /api/v1/villages/{id}/names',
      page: '/[locale]/arhiv/[id]/[...rest]',
      trace: '0af7651916cd43dd8448eb211c80319c',
      status: 404,
      refusal: 'not_found',
      consumer: 'graph-nodes',
      event: 'tree.saved',
      position: 12_345_678_901,
      attempt: 12,
      outcome: 'given up',
      task: 'spread',
      late: 'uploads',
      milliseconds: 31,
      databaseTimes: 3,
      databaseMilliseconds: 12,
      storageTimes: 1,
      storageMilliseconds: 7,
      broken: { name: 'TypeError', at: ['at save (file:///app/packages/core/src/a.ts:1:2)'] },
    };

    expect(read(record)).toMatchObject({ time: '2027-03-01T08:00:00.000Z', ...record });
  });

  it('speaks of a mistake as Google looks for it, and says no more than we know', () => {
    const broken: Broken = {
      name: 'TypeError',
      at: ['at save (file:///app/a.ts:1:2)', 'at run (file:///app/b.ts:3:4)'],
      cause: { name: 'RangeError', at: ['at cut (file:///app/c.ts:5:6)', 'Иван Примеров'] },
    };

    expect(read({ outcome: 'postponed', broken })).toEqual({
      time: '2027-03-01T08:00:00.000Z',
      outcome: 'postponed',
      severity: 'ERROR',
      '@type': 'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent',
      message: [
        'TypeError',
        '    at save (file:///app/a.ts:1:2)',
        '    at run (file:///app/b.ts:3:4)',
        'Caused by: RangeError',
        '    at cut (file:///app/c.ts:5:6)',
        '    (left out)',
      ].join('\n'),
      broken: {
        ...broken,
        cause: { name: 'RangeError', at: ['at cut (file:///app/c.ts:5:6)', '(left out)'] },
      },
    });
  });

  it('only warns of work that is tried once more', () => {
    expect(read({ outcome: 'postponed' })).toHaveProperty('severity', 'WARNING');
    expect(read({ outcome: 'done' })).not.toHaveProperty('severity');
  });

  it('is one line, also when there is almost nothing to say', () => {
    expect(logLine({}, time)).toBe('{"time":"2027-03-01T08:00:00.000Z"}');
  });

  it('never has a name, an address, a token or a text, whichever way they come', async () => {
    const fields: readonly (keyof LogRecord)[] = [
      'requestId',
      'route',
      'status',
      'refusal',
      'consumer',
      'event',
      'position',
      'attempt',
      'outcome',
      'task',
      'late',
      'milliseconds',
      'page',
      'trace',
      'databaseTimes',
      'databaseMilliseconds',
      'storageTimes',
      'storageMilliseconds',
    ];
    await fc.assert(
      fc.property(personal, (secret) => {
        const record = Object.fromEntries(fields.map((field) => [field, secret])) as LogRecord;
        const everywhere = {
          ...record,
          [secret]: secret,
          message: secret,
          broken: {
            name: secret,
            at: [secret, `at save (${secret})`],
            cause: { name: secret, at: [secret], message: secret },
          },
        };

        const line = logLine(everywhere, time);

        // A word that JSON writes in another way would hide from this look, so it is read back.
        expect(JSON.stringify(JSON.parse(line))).toBe(line);
        expect(line).not.toContain(secret);
        expect(Object.keys(JSON.parse(line) as object).sort()).toEqual(
          ['time', 'broken', 'severity', '@type', 'message', ...fields].sort(),
        );
      }),
      { numRuns: 500 },
    );
  });

  it.each<[string, LogRecord]>([
    ['the address that was asked for', { route: 'GET /api/v1/people?name=Ivan' }],
    ['a page with what was asked for', { page: '/arhiv?duma=ivan' }],
    ['a page of somebody', { page: '/[locale]/hora/Ivan' }],
    ['an id in the address', { route: 'GET /api/v1/people/0197b6a0' }],
    ['a phone number in place of a time', { milliseconds: 888_123_456 }],
    ['half a number', { status: 1.5 }],
    ['a word that is too long for one', { task: 'a'.repeat(41) }],
    ['a refusal of nobody', { refusal: 'not found: Ivan' as ErrorCode }],
  ])('leaves out %s', (_, record) => {
    const [field = ''] = Object.keys(record);

    expect(read(record)).toMatchObject({ [field]: '(left out)' });
  });

  it('is written with the time and a line break', () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    writeLog({ task: 'tidy' });

    expect(write).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^\{"time":"[\dT:.-]+Z","task":"tidy"\}\n$/u),
    );
  });

  it('names the request at hand', () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const traceId = '0af7651916cd43dd8448eb211c80319c';
    const span = trace.wrapSpanContext({ traceId, spanId: 'b7ad6b7169203331', traceFlags: 1 });
    vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    writeLog({ broken: whereItBroke(new RangeError()) });

    expect(JSON.parse(String(write.mock.calls[0]?.[0]))).toMatchObject({ trace: traceId });
  });
});

describe('the console after it was taken over', () => {
  const taken = () => {
    const [records, before]: [LogRecord[], object] = [[], { ...console }];
    takeOverConsole((record) => records.push(record));
    return { records, restore: () => Object.assign(console, before) };
  };

  it.each(['error', 'warn'] as const)('turns "%s" into a line without the text', (level) => {
    const { records, restore } = taken();
    // eslint-disable-next-line no-console -- This is what a library does.
    console[level]('Could not save', new RangeError('Иван Примеров is too long'));
    // eslint-disable-next-line no-console -- This is what a library does.
    console[level]('Иван Примеров is too long');
    restore();

    expect(records.map(({ broken }) => broken?.name)).toEqual(['RangeError', 'Printed']);
    expect(records.map(({ broken }) => broken?.at[0])).toEqual([
      expect.stringContaining('log.test.ts'),
      expect.stringContaining('log.ts'),
    ]);
    expect(JSON.stringify(records)).not.toContain('Примеров');
  });
});
