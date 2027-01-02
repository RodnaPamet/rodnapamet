import type { Log } from '@rodnapamet/core/log';
import type { Deliveries } from '@rodnapamet/db';
import type { Consumer, Tools } from './consumer.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How long an event may wait, in seconds, by who notices when it is late. docs/procedures/alarms.md */
export const PATIENCE = {
  /** A member looks at the page and waits for the own photograph. */
  uploads: 600,
  /** Letters and text messages. Some hold a code with which somebody wants to come in. */
  letters: 600,
  /** What is written in a picture or said in a recording. It comes when nothing else is to do. */
  texts: 24 * 3600,
  /** Everything of which nobody waits for the result. */
  rest: 3600,
} as const;

export type Duty = keyof typeof PATIENCE;

/** Harmful programs change from day to day. Three days without news are more than a holiday of whoever makes the list. */
const OLDEST_LIST = 72 * HOUR;
/** The scanner answers this at once, or it is not well. */
const SCANNER_SECONDS = 10;

export interface Watch {
  /** That a task is done again and again, and how long it pauses between. */
  readonly expect: (task: string, pause: number) => void;
  readonly done: (task: string) => void;
  /** Writes one line that it has looked, and one for each thing that is late. */
  readonly look: () => Promise<void>;
}

/**
 * Looks at what the worker should have done by now. Mistakes tell of themselves. This is for what tells nothing: work
 * that waits although nobody makes a mistake.
 */
export function startWatch({
  database: { deliveries },
  tools: { clock, scanner },
  consumers,
  log,
}: {
  readonly database: { readonly deliveries: Pick<Deliveries, 'late'> };
  readonly tools: Pick<Tools, 'clock' | 'scanner'>;
  readonly consumers: readonly Consumer[];
  readonly log: Log;
}): Watch {
  const now = () => clock.now().getTime();
  const rounds = new Map<string, { readonly patience: number; last: number }>();
  const allowed = consumers.map(({ name, duty }) => ({
    consumer: name,
    duty,
    seconds: PATIENCE[duty],
  }));
  const isRoundLate = () =>
    [...rounds.values()].some(({ patience, last }) => now() - last > patience);
  const isScannerLate = async () => {
    if (!scanner) return false;
    try {
      const made = await scanner.knowsUntil(AbortSignal.timeout(SCANNER_SECONDS * 1000));
      return now() - made.getTime() > OLDEST_LIST;
    } catch {
      return true;
    }
  };
  return {
    // After a mistake a task waits for longer, so one that succeeds the next time is not late yet.
    expect: (task, pause) => {
      rounds.set(task, { patience: Math.max(3 * pause, HOUR / 2), last: now() });
    },
    done: (task) => {
      const round = rounds.get(task);
      if (round) round.last = now();
    },
    look: async () => {
      const late = [
        ...(await deliveries.late(allowed)),
        ...(isRoundLate() ? ['rounds'] : []),
        ...((await isScannerLate()) ? ['scanner'] : []),
      ];
      for (const one of late) log({ task: 'watch', late: one });
      log({ task: 'watch', outcome: 'done' });
    },
  };
}
