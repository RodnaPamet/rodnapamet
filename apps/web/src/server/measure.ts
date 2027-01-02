import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { TracerProvider, type ReadableSpan, type SpanProcessor } from '@opentelemetry/sdk-trace';
import { writeLog, type Log } from '@rodnapamet/core/log';
import type { WaitedFor } from '@rodnapamet/db';

/** What one request has waited for so far. */
type Waits = Record<WaitedFor, { times: number; milliseconds: number }>;

/** Next.js loads this file more than once, and each of them asks about the same requests. */
const WAITS = Symbol.for('rodnapamet.waits');

function waitsOf(): WeakMap<object, Waits> {
  const shared = globalThis as typeof globalThis & { [WAITS]?: WeakMap<object, Waits> };
  return (shared[WAITS] = shared[WAITS] ?? new WeakMap<object, Waits>());
}

const noneYet = (): Waits => ({
  database: { times: 0, milliseconds: 0 },
  storage: { times: 0, milliseconds: 0 },
});

const millisecondsOf = ({ duration: [seconds, nanoseconds] }: ReadableSpan) =>
  seconds * 1000 + nanoseconds / 1_000_000;

const forTheLog = ({ database, storage }: Waits) => ({
  databaseTimes: database.times,
  databaseMilliseconds: Math.round(database.milliseconds),
  storageTimes: storage.times,
  storageMilliseconds: Math.round(storage.milliseconds),
});

const isWait = (name: string): name is WaitedFor => name === 'database' || name === 'storage';

/**
 * The page that Next.js has shown with this piece of work, as the folder of the site calls it. The API writes
 * its own lines. A request that only passed through proxy.ts has no page yet.
 */
function pageOf({ attributes }: ReadableSpan): string | undefined {
  const page = attributes['next.route'];
  if (attributes['next.span_type'] !== 'BaseServer.handleRequest') return undefined;
  return typeof page === 'string' && !page.startsWith('/api/') ? page : undefined;
}

/**
 * Hears of each piece of work when it begins and when it ends. Nothing of it leaves this server: what comes
 * of it is one line in our own log for each page that was shown (ADR 0078).
 */
export const measurements = (log: Log): SpanProcessor => ({
  onStart: (span, parent) => {
    const above = trace.getSpan(parent);
    // Whatever belongs to one request counts together.
    waitsOf().set(span, (above && waitsOf().get(above)) ?? noneYet());
  },
  onEnd: (span) => {
    const waits = waitsOf().get(span) ?? noneYet();
    if (isWait(span.name)) {
      waits[span.name].times += 1;
      waits[span.name].milliseconds += millisecondsOf(span);
    }
    const page = pageOf(span);
    if (page === undefined) return;
    log({
      page,
      trace: span.spanContext().traceId,
      status: Number(span.attributes['http.status_code']),
      milliseconds: Math.round(millisecondsOf(span)),
      ...forTheLog(waits),
    });
  },
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
});

/** What the request at hand has waited for, for a line that is written about it. */
export function waitedSoFar() {
  const span = trace.getActiveSpan();
  const waits = span && waitsOf().get(span);
  return waits ? forTheLog(waits) : {};
}

export function startMeasuring(log: Log = writeLog): void {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(new TracerProvider({ spanProcessors: [measurements(log)] }));
}
