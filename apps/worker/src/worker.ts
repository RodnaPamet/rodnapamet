import { randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { eraseDue } from '@rodnapamet/core/accounts';
import { tidyArchive } from '@rodnapamet/core/archive';
import { remindOfRequests } from '@rodnapamet/core/data-requests/letters';
import type { Log } from '@rodnapamet/core/log';
import { gatherNotifications } from '@rodnapamet/core/notifications';
import { renewSearch } from '@rodnapamet/core/search';
import type { Database, Delivery } from '@rodnapamet/db';
import { whereItBroke, type Broken } from '@rodnapamet/domain';
import type { Consumer, Tools } from './consumer.ts';
import { startWatch } from './watch.ts';

export interface WorkerOptions {
  readonly database: Database;
  /** What consumers work with, besides the database. */
  readonly tools: Tools;
  readonly consumers: readonly Consumer[];
  readonly log: Log;
  /** How many events are handled at the same time. */
  readonly hands?: number;
  readonly attempts?: number;
  /** How long an event stays with a worker that gives no sign of life. */
  readonly leaseSeconds?: number;
  /** How long to wait after there was nothing to do. */
  readonly pauseMs?: number;
}

export interface Worker {
  /** Takes nothing new and waits for what is running. After the grace it asks that to end as well. */
  readonly stop: (graceMs?: number) => Promise<void>;
}

const HOUR = 3_600_000;
const MINUTE = 60_000;

export function startWorker({
  database,
  tools,
  consumers,
  log,
  hands = 4,
  attempts = 12,
  leaseSeconds = 60,
  pauseMs = 1000,
}: WorkerOptions): Worker {
  const { deliveries } = database;
  const byName = new Map(consumers.map((consumer) => [consumer.name, consumer]));
  if (byName.size < consumers.length) throw new Error('Two consumers have the same name.');
  const wanted = consumers.flatMap(({ name, events }) =>
    events.map((event) => ({ consumer: name, event })),
  );
  /** Somebody waits for a code while others send books, so the first hand takes only what does not last. */
  const quick = consumers.filter(({ isSlow }) => !isSlow);
  const light = consumers.filter(({ isHeavy }) => !isHeavy);
  const takenBy = (hand: number) => (hand === hands - 1 ? consumers : hand === 0 ? quick : light);
  const stopping = new AbortController();
  const hurry = new AbortController();
  const watch = startWatch({ database, tools, consumers, log });

  /** Does the task again at once while there is more to do, otherwise after a pause. */
  const repeat = async (task: string, pause: number, work: () => Promise<boolean>) => {
    watch.expect(task, pause);
    while (!stopping.signal.aborted) {
      let wait = pause;
      try {
        if (await work()) wait = 0;
        watch.done(task);
      } catch (error) {
        // Most likely the database is away. Nothing is lost: the event is still there.
        log({ task, broken: whereItBroke(error) });
        wait = Math.min(pause * 10, HOUR);
      }
      await sleep(wait, undefined, { signal: stopping.signal }).catch(() => undefined);
    }
  };

  const takeOne = async (from: readonly Consumer[]) => {
    const names = from.map(({ name }) => name);
    const delivery = await deliveries.take(names, leaseSeconds);
    const consumer = delivery && byName.get(delivery.consumer);
    if (consumer) await deliver(delivery, consumer);
    return delivery !== undefined;
  };

  const deliver = async (delivery: Delivery, consumer: Consumer) => {
    const start = performance.now();
    const broken = await attempt(delivery, consumer);
    const outcome = !broken ? 'done' : delivery.attempt < attempts ? 'postponed' : 'given up';
    const held = !broken
      ? await deliveries.finish(delivery)
      : outcome === 'postponed'
        ? await deliveries.postpone(delivery, secondsAfter(delivery.attempt), broken)
        : await deliveries.giveUp(delivery, broken);
    log({
      consumer: consumer.name,
      event: delivery.event.name,
      position: delivery.position,
      attempt: delivery.attempt,
      outcome: held ? outcome : 'lost',
      milliseconds: Math.round(performance.now() - start),
      ...(broken && { broken }),
    });
  };

  const attempt = async (delivery: Delivery, consumer: Consumer): Promise<Broken | undefined> => {
    const lost = new AbortController();
    const leaseMs = leaseSeconds * 1000;
    let heldUntil = performance.now() + leaseMs;
    const renew = async () => {
      const asked = performance.now();
      try {
        if (await deliveries.renew(delivery, leaseSeconds)) heldUntil = asked + leaseMs;
        else lost.abort();
      } catch {
        // The database is away. That is no harm until the lease is over.
        if (performance.now() > heldUntil - leaseMs / 3) lost.abort();
      }
    };
    const renewal = setInterval(() => void renew(), leaseMs / 3);
    try {
      // The workers before this one died without a word, so the event itself may be the reason.
      if (delivery.attempt > attempts) throw new WorkersDied();
      const signal = AbortSignal.any([lost.signal, hurry.signal]);
      // It was taken in the moment in which everything had to end. Nobody would tell it again.
      signal.throwIfAborted();
      await consumer.handle(delivery.event, { ...tools, database, signal });
      return undefined;
    } catch (error) {
      return whereItBroke(error);
    } finally {
      clearInterval(renewal);
    }
  };

  const running = Promise.all([
    repeat('spread', pauseMs, async () => (await deliveries.spread(wanted)) > 0),
    repeat('tidy', HOUR, () => deliveries.tidy().then(() => false)),
    repeat('erase', HOUR, () => eraseDue({ database, clock: tools.clock })),
    repeat('clean', HOUR, () => tidyArchive({ ...tools, database })),
    repeat('renew', HOUR, () => renewSearch({ database, clock: tools.clock })),
    repeat('gather', MINUTE, () => gatherNotifications({ database, clock: tools.clock })),
    repeat('remind', HOUR, () => remindOfRequests({ ...tools, database }).then(() => false)),
    repeat('watch', MINUTE, () => watch.look().then(() => false)),
    ...Array.from({ length: hands }, (_, hand) =>
      repeat('take', pauseMs, () => takeOne(takenBy(hand))),
    ),
  ]);

  return {
    stop: async (graceMs = 20_000) => {
      stopping.abort();
      const timer = setTimeout(() => {
        hurry.abort();
      }, graceMs);
      await running;
      clearTimeout(timer);
    },
  };
}

class WorkersDied extends Error {
  override readonly name = 'WorkersDied';
}

/** 5 seconds, 20, 80 and so on, up to an hour: a service that is down for a while is no reason to give up. */
export const secondsAfter = (attempt: number) =>
  Math.min(3600, 5 * 4 ** (attempt - 1)) * (1 + randomInt(200) / 1000);
