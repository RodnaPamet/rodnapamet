import { trace } from '@opentelemetry/api';
import type { ErrorCode } from '@rodnapamet/contracts';
import { whereItBroke, type Broken } from '@rodnapamet/domain';
import { systemClock } from './clock.ts';

/**
 * Everything that can stand in the log. There is no field for a text, because whatever can hold a
 * text will one day hold a name.
 */
export interface LogRecord {
  /** Leads from an answer of the API to this line. */
  readonly requestId?: string;
  /** As in the contract, so without the ids that were asked for. */
  readonly route?: string;
  /** A page that was shown, as the folder of the site calls it, so without what was asked for. */
  readonly page?: string;
  /** Leads from one line to the others that were written about the same request. */
  readonly trace?: string;
  readonly status?: number;
  readonly refusal?: ErrorCode;
  readonly consumer?: string;
  readonly event?: string;
  /** Finds the event in the database. */
  readonly position?: number;
  readonly attempt?: number;
  /** "lost" means that it took too long and somebody else may have done it as well. */
  readonly outcome?: 'done' | 'postponed' | 'given up' | 'lost';
  readonly task?: string;
  /** What should have been done by now, as the watch of the worker calls it. */
  readonly late?: string;
  readonly milliseconds?: number;
  /** How often this work turned to the database, and how long that took in all. */
  readonly databaseTimes?: number;
  readonly databaseMilliseconds?: number;
  /** The same for the storage of files. */
  readonly storageTimes?: number;
  readonly storageMilliseconds?: number;
  readonly broken?: Broken;
}

export type Log = (record: LogRecord) => void;

type Check = (value: unknown) => boolean;

const matches =
  (shape: RegExp): Check =>
  (value) =>
    typeof value === 'string' && shape.test(value);
const upTo =
  (most: number): Check =>
  (value) =>
    Number.isInteger(value) && Number(value) >= 0 && Number(value) <= most;

/** A word from our own code, such as "tree.saved". */
const WORD = matches(/^(?=.{1,40}$)[a-z]+(?:[.-][a-z]+)*$/u);
const DAY = 86_400_000;

/**
 * The types above hold only until somebody goes around them, or passes a name as a "task". So each
 * value is looked at once more on its way out, and what looks odd is left out.
 */
const CHECKS: Record<Exclude<keyof LogRecord, 'broken'>, Check> = {
  requestId: matches(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u),
  route: matches(/^[A-Z]{3,7} (?:\/(?:v\d|[a-z-]{1,30}|\{[a-zA-Z]{1,30}\}))+$/u),
  page: matches(/^(?:\/|(?:\/(?:[a-z\d._-]{1,30}|\[(?:\.{3})?[a-zA-Z]{1,30}\]))+)$/u),
  trace: matches(/^[0-9a-f]{32}$/u),
  status: upTo(599),
  refusal: matches(/^[a-z]+(?:_[a-z]+)?$/u),
  consumer: WORD,
  event: WORD,
  position: upTo(Number.MAX_SAFE_INTEGER),
  attempt: upTo(1000),
  outcome: matches(/^(?:done|postponed|given up|lost)$/u),
  task: WORD,
  late: WORD,
  milliseconds: upTo(DAY),
  databaseTimes: upTo(10_000),
  databaseMilliseconds: upTo(DAY),
  storageTimes: upTo(10_000),
  storageMilliseconds: upTo(DAY),
};
/** The name of a class, such as "TypeError", or what else can be thrown. */
const NAME_OF_ERROR = matches(
  /^(?=.{1,60}$)(?:(?:[A-Z]+[a-z]+)+\d{0,3}|string|number|object|undefined)$/u,
);
const PLACE = matches(/^at (?=.{1,400}$)[\w@./:+~[\]()$<># -]*(?::\d+:\d+|<anonymous>)\)?$/u);

const LEFT_OUT = '(left out)';

/** One JSON object on one line, which every collector of logs understands. */
export function logLine(record: LogRecord, time: Date): string {
  const kept = Object.entries(CHECKS).flatMap(([field, isFine]) => {
    const value = record[field as keyof typeof CHECKS];
    return value === undefined ? [] : [[field, isFine(value) ? value : LEFT_OUT] as const];
  });
  return JSON.stringify({
    time: time.toISOString(),
    ...(record.outcome === 'postponed' && { severity: 'WARNING' }),
    ...Object.fromEntries(kept),
    ...(record.broken && asMistake(checkedBroken(record.broken))),
  });
}

/**
 * In the words in which Google's Error Reporting looks for mistakes. It puts those together that broke at the
 * same place, and tells when a new one comes. The message says no more than the field beside it.
 */
const asMistake = (broken: Broken) => ({
  severity: 'ERROR',
  '@type': 'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent',
  message: stackOf(broken),
  broken,
});

const stackOf = ({ name, at, cause }: Broken): string =>
  [
    name,
    ...at.map((place) => `    ${place}`),
    ...(cause ? [`Caused by: ${stackOf(cause)}`] : []),
  ].join('\n');

function checkedBroken({ name, at, cause }: Broken): Broken {
  return {
    name: NAME_OF_ERROR(name) ? name : LEFT_OUT,
    at: at.map((place) => (PLACE(place) ? place : LEFT_OUT)),
    ...(cause && { cause: checkedBroken(cause) }),
  };
}

/** Writes a line. One that belongs to a request names it, so that the lines about it are found together. */
export const writeLog: Log = (record) => {
  const request = trace.getActiveSpan()?.spanContext().traceId;
  const line = logLine({ ...(request && { trace: request }), ...record }, systemClock.now());
  process.stdout.write(`${line}\n`);
};

/** Something that was printed without an error. It leads to whoever printed it. */
class Printed extends Error {
  override readonly name = 'Printed';
}

/**
 * Next.js and other libraries print mistakes by themselves, together with their texts, which may
 * quote what somebody wrote. From here on such a mistake becomes a line like all others.
 */
export function takeOverConsole(log: Log = writeLog): void {
  const instead = (...printed: unknown[]) => {
    const error = printed.find((thing) => thing instanceof Error) ?? new Printed();
    log({ broken: whereItBroke(error) });
  };
  Object.assign(globalThis.console, { error: instead, warn: instead });
}
