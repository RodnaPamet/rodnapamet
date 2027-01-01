import type { SystemTransaction, ViewerTransaction } from './database.ts';
import { emit } from './events.ts';
import { Prisma, type PrismaClient } from './generated/client.ts';
import type { HeldMember } from './members.ts';
import { DATA_HANDLING } from './personal-data.ts';

/** How a consent has ended, and who of the team has heard it on the telephone. */
export type TakenBack = { readonly consentId: string; readonly at: Date } & (
  | { readonly way: 'account' | 'code' | 'leaving' | 'gone' }
  | { readonly way: 'telephone'; readonly takenBy: string }
);

interface Ended {
  readonly id: string;
}

type RawSql = Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;

/** Tables whose rows are there only as long as a consent stands, with the column that names it. */
const STORES = Object.entries(DATA_HANDLING).flatMap(([table, handling]) =>
  handling.personal && handling.withdrawn !== 'keep'
    ? [{ table: name(table), consent: name(handling.withdrawn.consent) }]
    : [],
);

/**
 * Takes a consent back, and with it all that we keep because of it. What the same person has agreed to
 * more than once for the same goes together: whoever says no means every time they said yes. News go to
 * an address, so there everybody with this address is the same person. Does nothing if the consent does
 * not stand any more. Answers how many have ended.
 */
export async function takeBackConsent(tx: SystemTransaction, what: TakenBack): Promise<number> {
  const raw = tx as unknown as RawSql;
  const ended = await raw.$queryRaw<Ended[]>`
    WITH asked AS (
      SELECT consent.*, coalesce(news_reader.email, member.email) AS address
      FROM consent
        LEFT JOIN news_reader ON news_reader.consent_id = consent.id
        LEFT JOIN member ON member.id = consent.member_id AND consent.purpose = 'news'
      WHERE consent.id = ${what.consentId}::uuid
        AND NOT EXISTS (SELECT FROM consent_withdrawal WHERE consent_id = consent.id)
    ), theirs AS (
      SELECT consent.id FROM asked JOIN consent ON consent.member_id = asked.member_id
      UNION SELECT consent.id FROM asked JOIN consent ON consent.slip_id = asked.slip_id
      UNION SELECT consent_id FROM asked JOIN news_reader ON news_reader.email = asked.address
      UNION SELECT consent.id FROM asked
        JOIN member ON member.email = asked.address JOIN consent ON consent.member_id = member.id
    )
    INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way, taken_by)
    SELECT consent.id, ${what.at}, ${what.way}::withdrawal_way,
      ${what.way === 'telephone' ? what.takenBy : null}::uuid
    FROM asked CROSS JOIN theirs JOIN consent ON consent.id = theirs.id
    WHERE consent.purpose = asked.purpose AND consent.thing_id IS NOT DISTINCT FROM asked.thing_id
    ON CONFLICT DO NOTHING
    RETURNING consent_id AS id`;
  await forget(tx, ended);
  return ended.length;
}

/**
 * Until the end of the transaction nobody else decides which items somebody has given, or whether they still stand
 * behind them. Without this an item could be brought in their name in the moment in which they take it back.
 */
export async function holdGiver(
  tx: SystemTransaction | ViewerTransaction,
  consentId: string,
): Promise<void> {
  // The other classes belong to the deliveries and to storage.ts. Members have no right to lock a consent.
  await (tx as unknown as RawSql).$executeRaw`
    SELECT pg_advisory_xact_lock(3, hashtext(${consentId}))`;
}

/** Takes back whatever a member has agreed to, because the account goes. Also news to their address. */
export async function takeBackEverything(
  tx: SystemTransaction,
  { id, email }: HeldMember,
  at: Date,
): Promise<void> {
  const ended = await (tx as unknown as RawSql).$queryRaw<Ended[]>`
    INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
    SELECT consent.id, ${at}, 'leaving' FROM consent
      LEFT JOIN news_reader ON news_reader.consent_id = consent.id
    WHERE (consent.member_id = ${id}::uuid OR news_reader.email = ${email})
      AND NOT EXISTS (SELECT FROM consent_withdrawal WHERE consent_id = consent.id)
    ON CONFLICT DO NOTHING
    RETURNING consent_id AS id`;
  await forget(tx, ended);
}

/**
 * Ends the consents to photographs and recordings that have been deleted, so that their proof goes some years later as
 * well. At most as many as asked for. An item is always here before anybody agrees to be in it, so none is only late.
 * Whoever gives photographs to a member can agree before these are here, so we wait until "unused".
 */
export async function endConsentsOfGone(
  tx: SystemTransaction,
  { at, unused, most }: { readonly at: Date; readonly unused: Date; readonly most: number },
): Promise<number> {
  const ended = await (tx as unknown as RawSql).$queryRaw<Ended[]>`
    INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
    SELECT consent.id, ${at}, 'gone' FROM consent
    WHERE NOT EXISTS (SELECT FROM consent_withdrawal WHERE consent_id = consent.id)
      AND CASE
        WHEN consent.purpose IN ('photo', 'recording', 'named', 'remembered') THEN NOT EXISTS (
          SELECT FROM archive_item WHERE id = consent.thing_id AND state <> 'removed'
        )
        WHEN consent.purpose = 'lent' THEN consent.given_at < ${unused}
          AND NOT EXISTS (SELECT FROM archive_item WHERE giver = consent.id)
        ELSE false
      END
    LIMIT ${most}
    ON CONFLICT DO NOTHING
    RETURNING consent_id AS id`;
  await forget(tx, ended);
  return ended.length;
}

/** Removes what we keep because of these consents, and tells of their end. */
async function forget(tx: SystemTransaction, ended: readonly Ended[]): Promise<void> {
  const ids = ended.map(({ id }) => id);
  for (const { table, consent } of STORES) {
    await (tx as unknown as RawSql).$executeRaw`
      DELETE FROM ${table} WHERE ${consent} = ANY(${ids}::uuid[])`;
  }
  await emit(tx, ...ids.map((about) => ({ name: 'consent.withdrawn', about }) as const));
}

/**
 * Removes what was written down for a consent that ended at the same moment. The worker does this every
 * hour, so nothing outlives a consent for longer.
 */
export async function sweepWithdrawn(system: RawSql): Promise<void> {
  for (const { table, consent } of STORES) {
    await system.$executeRaw`
      DELETE FROM ${table} USING consent_withdrawal
      WHERE consent_withdrawal.consent_id = ${table}.${consent}`;
  }
}

/** A table or a column, by a name that stands in our own code. */
function name(text: string): Prisma.Sql {
  return Prisma.raw(`"${text}"`);
}
