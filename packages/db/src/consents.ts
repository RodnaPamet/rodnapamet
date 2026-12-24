import type { SystemTransaction } from './database.ts';
import { Prisma, type PrismaClient } from './generated/client.ts';
import { DATA_HANDLING } from './personal-data.ts';

/** How somebody has taken a consent back, and who of the team has heard it on the telephone. */
export type TakenBack = { readonly consentId: string; readonly at: Date } & (
  { readonly way: 'account' | 'code' } | { readonly way: 'telephone'; readonly takenBy: string }
);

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
  const ended = await raw.$queryRaw<{ readonly id: string }[]>`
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
  const ids = ended.map(({ id }) => id);
  for (const { table, consent } of STORES) {
    await raw.$executeRaw`DELETE FROM ${table} WHERE ${consent} = ANY(${ids}::uuid[])`;
  }
  return ids.length;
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
