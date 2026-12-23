import type { ErrorCode } from '@rodnapamet/contracts';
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
      status: 404,
      refusal: 'not_found',
      consumer: 'graph-nodes',
      event: 'tree.saved',
      position: 12_345_678_901,
      attempt: 12,
      outcome: 'given up',
      task: 'spread',
      milliseconds: 31,
      broken: { name: 'TypeError', at: ['at save (file:///app/packages/core/src/a.ts:1:2)'] },
    };

    expect(read(record)).toEqual({ time: '2027-03-01T08:00:00.000Z', ...record });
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
      'milliseconds',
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
          ['time', 'broken', ...fields].sort(),
        );
      }),
      { numRuns: 500 },
    );
  });

  it.each<[string, LogRecord]>([
    ['the address that was asked for', { route: 'GET /api/v1/people?name=Ivan' }],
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
