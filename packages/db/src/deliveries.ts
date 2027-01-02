import {
  ACT_RECORD_YEARS,
  CONSENT_RECORD_YEARS,
  dayInBulgaria,
  NOTIFICATION_DAYS,
  REQUEST_LINK_DAYS,
  REQUEST_RECORD_YEARS,
  SYSTEM_RECORD_YEARS,
  type Broken,
} from '@rodnapamet/domain';
import { sweepWithdrawn } from './consents.ts';
import type { EventData, EventName } from './events.ts';
import type { PrismaClient } from './generated/client.ts';

/** An event as a consumer gets it. */
export interface DeliveredEvent {
  readonly id: string;
  readonly name: EventName;
  readonly about: string;
  readonly data: EventData;
  /** The member who caused it, or nothing when the system did. */
  readonly memberId?: string;
  readonly createdAt: Date;
}

/** One event that one worker has taken on behalf of one consumer. */
export interface Delivery {
  readonly consumer: string;
  readonly position: number;
  readonly claim: string;
  /** 1 the first time. It also counts the attempts of workers that died. */
  readonly attempt: number;
  readonly event: DeliveredEvent;
}

/** Work that was given up. Later events for the same consumer about the same thing wait for it. */
export interface Failure {
  readonly consumer: string;
  readonly position: number;
  readonly name: string;
  readonly about: string;
  readonly attempts: number;
  readonly failedAt: Date;
  readonly broken: Broken;
}

/** How long the work of one consumer may wait before it is late, and under which name that is told. */
export interface Patience {
  readonly consumer: string;
  readonly duty: string;
  readonly seconds: number;
}

/**
 * Hands events to consumers: at least once, one at a time and in order for each thing they are about.
 * Whoever takes an event has to finish it within the lease, or renew the lease. After that somebody
 * else may take it. The answer "false" means that this has happened.
 */
export interface Deliveries {
  /**
   * Gives each new event to all consumers that want it. Says how many events there were. One that nobody here wants
   * stays, because a newer version of the site can already say what only the newer worker understands.
   */
  readonly spread: (
    wanted: readonly { readonly consumer: string; readonly event: EventName }[],
  ) => Promise<number>;
  readonly take: (
    consumers: readonly string[],
    leaseSeconds: number,
  ) => Promise<Delivery | undefined>;
  readonly renew: (delivery: Delivery, leaseSeconds: number) => Promise<boolean>;
  readonly finish: (delivery: Delivery) => Promise<boolean>;
  /** Puts it back, to be taken again after a pause. */
  readonly postpone: (delivery: Delivery, seconds: number, broken: Broken) => Promise<boolean>;
  readonly giveUp: (delivery: Delivery, broken: Broken) => Promise<boolean>;
  /** The oldest failures first, at most 100. */
  readonly failures: () => Promise<Failure[]>;
  /**
   * The duties that are behind, each once: those of the consumers with an event that has waited for too long, "rest"
   * for one that nobody here knows, and "failures" while there are any.
   */
  readonly late: (patience: readonly Patience[]) => Promise<string[]>;
  /** Starts the attempts from the beginning. The answer is false if there is no such failure. */
  readonly replay: (consumer: string, position: number) => Promise<boolean>;
  /** Removes what nobody needs any more. */
  readonly tidy: () => Promise<void>;
}

const EVENTS_AT_ONCE = 500;
/** How long delivered events stay, to find out what happened when something looks wrong. */
const DAYS_KEPT = 7;
/** How long an event may wait for a worker that knows it. */
const STRANGE_SECONDS = 3600;
/** What somebody works on gets so many times as long: a book takes its time, and is not forgotten meanwhile. */
const WHILE_HELD = 6;
/** How long messages from the form stay, in case the letter with one gets lost. Visitors are told. */
const MESSAGE_DAYS = 30;
/** Longer than any link in a letter works. */
const PROOF_DAYS = 1;
/** How long it can be found out who of the team gave an account to whom. */
const RECOVERY_RECORD_DAYS = 365;
/** The same for a role that somebody had, and for a decision about somebody who applied for one. */
const ROLE_RECORD_DAYS = 365;
/** The same for why an account was suspended, an item taken down or reported, so that a second time is not taken for the first. */
const REASONS_RECORD_DAYS = 365;

export function openDeliveries(system: PrismaClient): Deliveries {
  /** Says when it may be taken again, by the clock of the database, which all workers share. */
  const wait = async (delivery: Delivery, seconds: number, claim: string | null, broken?: Broken) =>
    (await system.$executeRaw`
      UPDATE delivery SET
        due_at = now() + make_interval(secs => ${seconds}),
        claim = ${claim}::uuid,
        broken = coalesce(${broken ? JSON.stringify(broken) : null}::jsonb, broken)
      WHERE consumer = ${delivery.consumer} AND position = ${delivery.position}
        AND claim = ${delivery.claim}::uuid`) > 0;
  return {
    // Whoever comes second waits for the locks, and then finds nothing left to do.
    spread: (wanted) => system.$executeRaw`
      WITH fresh AS (
        SELECT position, name, aggregate_id FROM outbox
        WHERE delivered_at IS NULL AND name = ANY(${wanted.map(({ event }) => event)}::text[])
        ORDER BY position LIMIT ${EVENTS_AT_ONCE} FOR UPDATE
      ), given AS (
        INSERT INTO delivery (consumer, position, aggregate_id)
        SELECT wanted.consumer, fresh.position, fresh.aggregate_id
        FROM fresh JOIN unnest(
          ${wanted.map(({ consumer }) => consumer)}::text[],
          ${wanted.map(({ event }) => event)}::text[]
        ) AS wanted (consumer, name) USING (name)
      )
      UPDATE outbox SET delivered_at = now() FROM fresh WHERE outbox.position = fresh.position`,

    // The database rounds "due_at" to thousandths of a second, half of them up. So it has to round the time it compares
    // it with too, or something that is due at once would not be due yet.
    take: async (consumers, leaseSeconds) => {
      const [row] = await system.$queryRaw<Taken[]>`
        WITH taken AS (
          UPDATE delivery SET
            attempts = attempts + 1,
            claim = gen_random_uuid(),
            due_at = now() + make_interval(secs => ${leaseSeconds})
          WHERE (consumer, position) = (
            SELECT consumer, position FROM delivery AS free
            WHERE consumer = ANY(${consumers}::text[]) AND failed_at IS NULL
              AND due_at <= now()::timestamptz(3)
              AND NOT EXISTS (
                SELECT FROM delivery AS earlier
                WHERE earlier.consumer = free.consumer
                  AND earlier.aggregate_id = free.aggregate_id
                  AND earlier.position < free.position
              )
            ORDER BY due_at, position LIMIT 1 FOR UPDATE SKIP LOCKED
          )
          RETURNING consumer, position, claim, attempts
        )
        SELECT taken.*, id, name, outbox.aggregate_id, data, member_id, created_at
        FROM taken JOIN outbox USING (position)`;
      return row && fromRow(row);
    },

    renew: (delivery, leaseSeconds) => wait(delivery, leaseSeconds, delivery.claim),
    finish: async ({ consumer, position, claim }) => {
      const where = { consumer, position, claim };
      return (await system.delivery.deleteMany({ where })).count > 0;
    },
    postpone: (delivery, seconds, broken) => wait(delivery, seconds, null, broken),
    giveUp: async (delivery, broken) =>
      (await system.$executeRaw`
        UPDATE delivery SET
          failed_at = now(), claim = NULL, broken = ${JSON.stringify(broken)}::jsonb
        WHERE consumer = ${delivery.consumer} AND position = ${delivery.position}
          AND claim = ${delivery.claim}::uuid`) > 0,

    failures: async () => {
      const rows = await system.delivery.findMany({
        where: { failedAt: { not: null } },
        orderBy: { position: 'asc' },
        take: 100,
        include: { event: true },
      });
      return rows.map(({ consumer, position, event, aggregateId, attempts, ...row }) => {
        // The database keeps these two together, and the query asks only for rows that have them.
        const { failedAt, broken } = row as unknown as Pick<Failure, 'failedAt' | 'broken'>;
        const about = { name: event.name, about: aggregateId };
        return { consumer, position: Number(position), ...about, attempts, failedAt, broken };
      });
    },
    late: async (patience) => {
      const rows = await system.$queryRaw<{ duty: string }[]>`
        WITH waiting AS (
          SELECT
            CASE WHEN failed_at IS NULL THEN coalesce(duty, 'rest') ELSE 'failures' END AS duty,
            failed_at IS NOT NULL OR created_at < now() - make_interval(secs =>
              coalesce(seconds, ${STRANGE_SECONDS})
              * CASE WHEN claim IS NOT NULL AND due_at > now() THEN ${WHILE_HELD} ELSE 1 END
            ) AS is_late
          FROM delivery JOIN outbox USING (position) LEFT JOIN unnest(
            ${patience.map(({ consumer }) => consumer)}::text[],
            ${patience.map(({ duty }) => duty)}::text[],
            ${patience.map(({ seconds }) => seconds)}::int[]
          ) AS known (consumer, duty, seconds) USING (consumer)
          UNION ALL
          SELECT 'rest', created_at < now() - make_interval(secs => ${STRANGE_SECONDS})
          FROM outbox WHERE delivered_at IS NULL
        )
        SELECT DISTINCT duty FROM waiting WHERE is_late ORDER BY duty LIMIT 100`;
      return rows.map(({ duty }) => duty);
    },
    replay: async (consumer, position) => {
      const { count } = await system.delivery.updateMany({
        where: { consumer, position, failedAt: { not: null } },
        data: { failedAt: null, attempts: 0, dueAt: new Date(0) },
      });
      return count > 0;
    },

    tidy: async () => {
      const now = new Date();
      const before = (days: number) => new Date(now.getTime() - days * 86_400_000);
      await system.outboxEvent.deleteMany({
        where: { deliveredAt: { lt: before(DAYS_KEPT) }, deliveries: { none: {} } },
      });
      await system.contactMessage.deleteMany({
        where: { createdAt: { lt: before(MESSAGE_DAYS) } },
      });
      const oldProof = { createdAt: { lt: before(PROOF_DAYS) } };
      await system.addressProof.deleteMany({ where: oldProof });
      await system.phoneCode.deleteMany({ where: oldProof });
      await system.identityCode.deleteMany({ where: oldProof });
      await system.contactCode.deleteMany({ where: oldProof });
      await system.halfSession.deleteMany({ where: oldProof });
      await system.authenticator.deleteMany({ where: { ...oldProof, confirmedAt: null } });
      const oldNotice = { createdAt: { lt: before(DAYS_KEPT) } };
      await system.accountNotice.deleteMany({ where: oldNotice });
      await system.recoveryNotice.deleteMany({ where: oldNotice });
      await system.notification.deleteMany({
        where: { createdAt: { lt: before(NOTIFICATION_DAYS) } },
      });
      await system.notificationRound.deleteMany({ where: { madeAt: { lt: before(DAYS_KEPT) } } });
      await system.accountRecovery.deleteMany({
        where: { openedAt: { lt: before(RECOVERY_RECORD_DAYS) } },
      });
      const oldRole = { lt: before(ROLE_RECORD_DAYS) };
      await system.roleGrant.deleteMany({ where: { endedAt: oldRole } });
      await system.stewardApplication.deleteMany({ where: { decidedAt: oldRole } });
      const longOver = { lt: before(REASONS_RECORD_DAYS) };
      await system.suspension.deleteMany({
        where: { OR: [{ endedAt: longOver }, { until: longOver }] },
      });
      // Contributors can remove what we have taken down, and then nobody decides about it any more.
      const isGone = { item: { state: 'removed', changedAt: longOver } } as const;
      await system.itemSeal.deleteMany({ where: { keepUntil: { lt: now } } });
      await system.itemTakedown.deleteMany({
        where: { OR: [{ endedAt: longOver }, { endedAt: null, ...isGone }] },
      });
      const isOver = {
        ...{ waitingSince: null, answeredAt: longOver },
        OR: [{ reconsideredAt: null }, { reconsideredAt: longOver }],
      };
      await system.report.deleteMany({ where: { OR: [isGone, isOver] } });
      // The text message with the code has gone long ago, or it never will.
      await system.consentSlip.updateMany({
        where: { phone: { not: null }, ...oldProof },
        data: { phone: null },
      });
      await sweepWithdrawn(system);
      await system.consent.deleteMany({
        where: { withdrawal: { withdrawnAt: { lt: yearsBefore(now, CONSENT_RECORD_YEARS) } } },
      });
      await system.consentSlip.deleteMany({ where: { consents: { none: {} } } });
      await system.dataRequest.deleteMany({
        where: {
          OR: [
            // A day longer than the link works.
            { confirmedAt: null, createdAt: { lt: before(REQUEST_LINK_DAYS + 1) } },
            { closedAt: { lt: yearsBefore(now, REQUEST_RECORD_YEARS) } },
          ],
        },
      });
      await system.auditEntry.deleteMany({
        where: {
          OR: [
            { createdAt: { lt: yearsBefore(now, ACT_RECORD_YEARS) } },
            { memberId: null, createdAt: { lt: yearsBefore(now, SYSTEM_RECORD_YEARS) } },
          ],
        },
      });
      // We need the day only until it has come.
      await system.profile.updateMany({
        where: { grownUpOn: { lte: new Date(dayInBulgaria(now)) } },
        data: { grownUpOn: null },
      });
      // A day longer than somebody can use it, because the letter about it may still be on its way.
      await system.formerContact.deleteMany({ where: { until: { lt: before(PROOF_DAYS) } } });
      await system.session.deleteMany({ where: { expiresAt: { lt: now } } });
      await system.idempotencyKey.deleteMany({ where: { expiresAt: { lt: now } } });
      await system.rateLimit.deleteMany({ where: { resetsAt: { lt: now } } });
    },
  };
}

function yearsBefore(moment: Date, years: number): Date {
  const before = new Date(moment);
  before.setUTCFullYear(moment.getUTCFullYear() - years);
  return before;
}

interface Taken {
  readonly consumer: string;
  readonly position: bigint;
  readonly claim: string;
  readonly attempts: number;
  readonly id: string;
  readonly name: EventName;
  readonly aggregate_id: string;
  readonly data: EventData;
  readonly member_id: string | null;
  readonly created_at: Date;
}

const fromRow = (row: Taken): Delivery => ({
  consumer: row.consumer,
  position: Number(row.position),
  claim: row.claim,
  attempt: row.attempts,
  event: {
    id: row.id,
    name: row.name,
    about: row.aggregate_id,
    data: row.data,
    ...(row.member_id !== null && { memberId: row.member_id }),
    createdAt: row.created_at,
  },
});
