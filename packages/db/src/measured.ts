import { trace } from '@opentelemetry/api';

/** What a request can wait for outside our own code. */
export type WaitedFor = 'database' | 'storage';

/**
 * Does the work and lets whoever measures know how long it took. It says nothing about the work itself. Where
 * nobody measures, which goes for the worker and for tests, it only does the work.
 */
export const measured = <Result>(what: WaitedFor, work: () => Promise<Result>): Promise<Result> =>
  trace.getTracer('rodnapamet').startActiveSpan(what, async (span) => {
    try {
      return await work();
    } finally {
      span.end();
    }
  });
