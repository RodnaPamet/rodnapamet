import { context, trace } from '@opentelemetry/api';
import type { LogRecord } from '@rodnapamet/core/log';
import { measured } from '@rodnapamet/db';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startMeasuring, waitedSoFar } from './measure.ts';

const lines: LogRecord[] = [];

beforeAll(() => {
  startMeasuring((line) => lines.push(line));
});
beforeEach(() => {
  lines.length = 0;
});
afterAll(() => {
  trace.disable();
  context.disable();
});

/** What Next.js does for each request. It learns the route only on the way. */
const serve = <Result>(
  attributes: Record<string, string | number>,
  work: () => Promise<Result>,
): Promise<Result> =>
  trace.getTracer('next.js').startActiveSpan(
    'GET',
    {
      attributes: {
        'next.span_type': 'BaseServer.handleRequest',
        'http.target': '/arhiv?duma=ivan',
      },
    },
    async (span) => {
      const result = await trace.getTracer('next.js').startActiveSpan('render', async (inner) => {
        const shown = await work();
        inner.end();
        return shown;
      });
      span.setAttributes(attributes);
      span.end();
      return result;
    },
  );

const SHOWN = { 'next.route': '/[locale]/arhiv', 'http.status_code': 200 };
const pause = (milliseconds: number) => () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

it('writes one line for a page, with what it waited for', async () => {
  await serve(SHOWN, async () => {
    await measured('database', pause(20));
    await Promise.all([measured('database', pause(1)), measured('storage', pause(1))]);
  });

  expect(lines).toEqual([
    {
      page: '/[locale]/arhiv',
      trace: expect.stringMatching(/^[\da-f]{32}$/u) as string,
      status: 200,
      milliseconds: expect.any(Number) as number,
      databaseTimes: 2,
      databaseMilliseconds: expect.any(Number) as number,
      storageTimes: 1,
      storageMilliseconds: expect.any(Number) as number,
    },
  ]);
  // A timer may ring a little early.
  expect(lines[0]?.databaseMilliseconds).toBeGreaterThanOrEqual(19);
  expect(lines[0]?.milliseconds).toBeGreaterThanOrEqual(19);
});

it('counts what broke as well, and only for the request that waited', async () => {
  const broken = serve(SHOWN, () =>
    measured('database', () => Promise.reject(new Error('The database is gone.'))).catch(
      () => 'sorry',
    ),
  );
  await Promise.all([broken, serve(SHOWN, pause(1))]);

  expect(lines.map(({ databaseTimes }) => databaseTimes).sort()).toEqual([0, 1]);
  expect(new Set(lines.map((line) => line.trace)).size).toBe(2);
});

it.each([
  ['an address of the API, which has its own line', { 'next.route': '/api/v1/health' }],
  ['a request that proxy.ts has only looked at', {}],
  [
    'a piece of a request',
    { 'next.route': '/[locale]', 'next.span_type': 'AppRender.getBodyResult' },
  ],
])('writes no line for %s', async (_, attributes) => {
  await serve({ 'http.status_code': 200, ...attributes }, pause(1));
  expect(lines).toEqual([]);
});

it('tells in the middle of a request what it has waited for so far', async () => {
  const told = await serve(SHOWN, async () => {
    await measured('storage', pause(1));
    return waitedSoFar();
  });
  expect(told).toMatchObject({ databaseTimes: 0, databaseMilliseconds: 0, storageTimes: 1 });
});

it('has nothing to tell outside a request', async () => {
  await measured('database', pause(1));
  expect(waitedSoFar()).toEqual({});
  expect(lines).toEqual([]);
});

it('has nobody to tell when it ends', async () => {
  const { measurements } = await import('./measure.ts');
  const processor = measurements(() => undefined);
  await expect(processor.forceFlush()).resolves.toBeUndefined();
  await expect(processor.shutdown()).resolves.toBeUndefined();
});
