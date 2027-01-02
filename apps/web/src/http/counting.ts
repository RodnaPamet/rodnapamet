import { createHmac } from 'node:crypto';
import { Refusal, TASK_ANSWER, type Contract } from '@rodnapamet/contracts';
import type { RateLimit, SharedLimit } from './rate-limit.ts';
import { newTask, readAnswer } from './tasks.ts';

/** What counting needs from the rest of the server. */
export interface Counter {
  readonly ledger: () => {
    readonly count: (
      bucket: string,
      seconds: number,
    ) => Promise<{ readonly requests: number; readonly startsAgain: Date }>;
  };
  /** Makes the names of counters useless to whoever reads them. */
  readonly secret: () => string;
}

/** Counts a request of one caller, and refuses it if there were too many. Who it is, it asks only if it counts. */
export async function countCaller(
  counter: Counter,
  contract: Contract,
  limit: RateLimit,
  caller: () => string,
): Promise<void> {
  if (!('unlimited' in limit)) await countUpTo(limit.requests, counter, contract, limit, caller());
}

/** A limit that many share, and what they have in common. */
export interface Shared extends SharedLimit {
  readonly about: string;
}

/**
 * Counts a request that is right against everything it has in common with those of other people. Those
 * who do no task can use up only what is free, however many they are. So they shut nobody out.
 */
export async function countShared(
  counter: Counter,
  contract: Contract,
  { headers }: Request,
  limits: readonly Shared[],
): Promise<void> {
  if (limits.length === 0) return;
  const secret = counter.secret();
  // A task is good only for the question for which it was given.
  const question = [contract.method, contract.path, ...limits.map(({ about }) => about)];
  const answer = readAnswer(secret, question, headers.get(TASK_ANSWER));
  const hasPaid =
    answer !== undefined &&
    (await countUp(counter, contract, answer.seconds, `task ${answer.task}`)).requests === 1;

  let tooMany = 0;
  for (const { about, limit, free } of hasPaid ? [] : limits) {
    if (free === undefined) continue;
    const { requests } = await countUp(counter, contract, limit.seconds, `free ${about}`);
    tooMany = Math.max(tooMany, requests - free);
  }
  if (tooMany > 0) {
    throw new Refusal('task_required', { task: newTask(secret, question, tooMany) });
  }

  for (const { about, limit, free } of limits) {
    if (free !== undefined && !hasPaid) continue;
    await countUpTo(limit.requests - (free ?? 0), counter, contract, limit, about);
  }
}

async function countUpTo(
  most: number,
  counter: Counter,
  contract: Contract,
  { seconds }: { readonly seconds: number },
  name: string,
): Promise<void> {
  const { requests, startsAgain } = await countUp(counter, contract, seconds, name);
  if (requests <= most) return;
  const wait = Math.ceil((startsAgain.getTime() - Date.now()) / 1000);
  throw new Refusal('rate_limited', { retryAfter: Math.max(1, wait) });
}

async function countUp(
  { ledger, secret }: Counter,
  { method, path }: Contract,
  seconds: number,
  name: string,
) {
  const bucket = createHmac('sha256', secret()).update(`${method} ${path} ${name}`).digest('hex');
  try {
    return await ledger().count(bucket, seconds);
  } catch (cause) {
    throw new Error('Requests can not be counted.', { cause });
  }
}
