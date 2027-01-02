import { Prisma } from './generated/client.ts';
import type { SystemTransaction, ViewerTransaction } from './database.ts';

/**
 * To whom the items belong that stay when their contributor leaves us: a row without an address, a telephone or a
 * name, to which nobody can sign in. ADR 0071.
 */
export const NOBODY = '00000000-0000-0000-0000-000000000000';

/**
 * What of it may stay: whatever everybody can see already. What the member has said yes to as the person in it goes with
 * them, because that yes ends.
 */
const mayStay = (memberId: string): Prisma.Sql => Prisma.sql`
  item.member_id = ${memberId}::uuid AND item.state = 'published' AND NOT EXISTS (
    SELECT FROM consent
    WHERE consent.member_id = ${memberId}::uuid AND (consent.thing_id = item.id OR consent.id = item.giver)
  )`;

/** How many items of a member can stay without them. */
export async function itemsThatMayStay(
  tx: SystemTransaction | ViewerTransaction,
  memberId: string,
): Promise<number> {
  const [found] = await (tx as Prisma.TransactionClient).$queryRaw<{ items: number }[]>`
    SELECT count(*)::integer AS items FROM archive_item AS item WHERE ${mayStay(memberId)} LIMIT 1`;
  return found?.items ?? 0;
}

/**
 * Takes the items that may stay away from a held member who is about to go. The places, people, files and texts of an
 * item follow it by themselves, and forget who has brought them: see the migration "items_of_nobody".
 */
export async function leaveToNobody(tx: SystemTransaction, memberId: string): Promise<void> {
  const raw = tx as Prisma.TransactionClient;
  await raw.$executeRaw`
    INSERT INTO member (id, language) VALUES (${NOBODY}::uuid, 'bg') ON CONFLICT DO NOTHING`;
  await raw.$executeRaw`
    UPDATE archive_item AS item SET member_id = ${NOBODY}::uuid WHERE ${mayStay(memberId)}`;
  // The ways in that the member had given to others.
  await tx.itemLink.deleteMany({ where: { memberId: NOBODY } });
  // The rest goes with the member. In an older copy of the database some of it may still be public, and would stay when
  // the member is deleted again.
  await raw.$executeRaw`
    INSERT INTO outbox (id, aggregate_type, aggregate_id, name, data)
    SELECT gen_random_uuid(), 'archive_item', id, 'archive_item.removed', '{}' FROM archive_item
    WHERE member_id = ${memberId}::uuid AND state <> 'removed'`;
}
