import type { RawSql } from './corrections.ts';
import type { ViewerTransaction } from './database.ts';

/** A link to an item, as its contributor sees it. */
export interface LinkMade {
  readonly id: string;
  readonly madeAt: Date;
  /** Until when it can be opened for the first time. */
  readonly endsAt: Date;
  readonly openedAt: Date | null;
  /** The name of whoever has opened it. */
  readonly openedBy: string | null;
}

/** Whether the viewer can give somebody a link to this item of theirs at this moment. */
export async function mayBeGiven(tx: ViewerTransaction, item: string): Promise<boolean> {
  const [answer] = await (tx as unknown as RawSql).$queryRaw<{ may: boolean }[]>`
    SELECT may_be_given(${item}::uuid) AS may LIMIT 1`;
  return answer?.may === true;
}

/** The links to an item of the viewer's, the last one first. Of an item of somebody else there are none. */
export const linksTo = (
  tx: ViewerTransaction,
  item: string,
  most: number,
): Promise<readonly LinkMade[]> =>
  (tx as unknown as RawSql).$queryRaw<LinkMade[]>`
    SELECT id, made_at AS "madeAt", ends_at AS "endsAt", opened_at AS "openedAt", opened_by AS "openedBy"
    FROM links_to_item(${item}::uuid) ORDER BY made_at DESC, id LIMIT ${most}`;

/**
 * Goes through a link that the viewer has opened: from now on this transaction sees the item behind it, and nothing
 * else that not everybody can see. Answers which one it is, or nothing if the link does not work at this moment.
 */
export async function behindLink(
  tx: ViewerTransaction,
  link: string,
): Promise<{ readonly item: string; readonly isPublic: boolean } | undefined> {
  const sql = tx as unknown as RawSql;
  await sql.$queryRaw`SELECT set_config('app.link_id', ${link}, true)`;
  const [found] = await sql.$queryRaw<{ item: string; isPublic: boolean }[]>`
    SELECT item, is_public AS "isPublic" FROM item_behind_link(${link}::uuid) LIMIT 1`;
  return found;
}

/** Counts that somebody has looked at an item that everybody can see. What its contributor looks at does not count. */
export async function countView(tx: ViewerTransaction, item: string): Promise<void> {
  await (tx as unknown as RawSql).$queryRaw`SELECT count_view(${item}::uuid)::text LIMIT 1`;
}
