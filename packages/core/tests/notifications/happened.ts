import type { testDatabase } from '@rodnapamet/db/testing';

/** What members are told of, as "what whom item", in the order in which it happened. */
export async function happened({
  admin,
}: Pick<Awaited<ReturnType<typeof testDatabase>>, 'admin'>): Promise<string[]> {
  const { rows } = await admin.query<{ told: string }>(
    `SELECT concat_ws(' ', kind, member_id, item_id, settlement) AS told
       FROM notification ORDER BY created_at, id`,
  );
  return rows.map(({ told }) => told);
}
