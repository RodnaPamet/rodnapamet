import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { stewardsOf } from '../src/stewards.ts';
import { PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

const NOW = new Date('2027-03-01T08:00:00Z');
const HOME = '1';

/** One settlement, and members who can be its stewards. */
async function village() {
  const db = await testDatabase();
  await plantSettlements(db, HOME);

  const joined = async (grownUpOn: string | null = null): Promise<Member> => {
    const member = newMember();
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, 'Някой', $2)
         ON CONFLICT (member_id) DO UPDATE SET grown_up_on = $2`,
      [member.id, grownUpOn],
    );
    return member;
  };
  const appoint = async (
    { id }: Member,
    shownAs: string | null,
    on = '2027-01-01',
  ): Promise<string> => {
    const grant = randomUUID();
    await db.admin.query(
      `INSERT INTO role_grant (id, member_id, role, settlement, granted_at, shown_as)
         VALUES ($1, $2, 'steward', $3, $4, $5)`,
      [grant, id, HOME, on, shownAs],
    );
    return grant;
  };
  const shown = (settlement = HOME) =>
    db.withViewer({ kind: 'visitor' }, (tx) => stewardsOf(tx, settlement, NOW));
  return { db, joined, appoint, shown };
}

describe('the stewards of a settlement', () => {
  it('are named to everybody as they chose, or only counted', async () => {
    const { joined, appoint, shown } = await village();
    await appoint(await joined(), null, '2027-01-02');
    await appoint(await joined(), 'Донка Примерова', '2027-01-01');
    expect(await shown()).toEqual(['Донка Примерова', null]);
    expect(await shown('2')).toEqual([]);
  });

  it('are not there while they may not act', async () => {
    const { db, joined, appoint, shown } = await village();
    const [ended, suspended, back, leaving, young, grown] = await Promise.all([
      ...[joined(), joined(), joined(), joined()],
      ...[joined('2027-03-02'), joined('2027-03-01')],
    ]);
    if (!ended || !suspended || !back || !leaving || !young || !grown) expect.fail();
    const grant = await appoint(ended, null);
    await db.admin.query('UPDATE role_grant SET ended_at = $2 WHERE id = $1', [grant, NOW]);
    await appoint(suspended, 'Затворен');
    await appoint(back, 'Отново тук', '2027-01-02');
    await appoint(leaving, 'Тръгва си');
    await appoint(young, 'Още малък');
    await appoint(grown, 'Вече голям', '2027-01-03');
    const suspend = (member: Member, until: string | null) =>
      db.admin.query(
        `INSERT INTO suspension (id, member_id, ground, cause, explanation, began_at, began_by, until)
           VALUES ($1, $2, 'rules', 'report', 'Пишеше обиди под чужди снимки.', '2027-02-01', $3, $4)`,
        [randomUUID(), member.id, randomUUID(), until],
      );
    await suspend(suspended, '2027-03-02');
    await suspend(back, '2027-02-28');
    await db.admin.query(`INSERT INTO departure (member_id, due_at) VALUES ($1, '2027-03-14')`, [
      leaving.id,
    ]);
    expect(await shown()).toEqual(['Отново тук', 'Вече голям']);
  });

  it('have no name there once their role has ended, and nobody else has one', async () => {
    const { db, joined, appoint } = await village();
    const grant = await appoint(await joined(), 'Донка Примерова');
    const end = (rest: string) =>
      db.admin.query(`UPDATE role_grant SET ended_at = '2027-02-01'${rest} WHERE id = $1`, [grant]);
    await expect(end('')).rejects.toThrow('role_grant_names_a_present_steward');
    await end(', shown_as = NULL');
    const { id } = await joined();
    await expect(
      db.admin.query(
        `INSERT INTO role_grant (id, member_id, role, granted_at, shown_as)
           VALUES ($1, $1, 'trusted', now(), 'Донка Примерова')`,
        [id],
      ),
    ).rejects.toThrow('role_grant_names_a_present_steward');
  });
});

describe('an application', () => {
  const application = (memberId: string) => ({
    ...{ id: randomUUID(), memberId, settlement: HOME, sentAt: NOW },
    ...{ why: 'Родът ми е оттам и ходя всяко лято.', shownAs: 'Донка Примерова' },
  });

  it('is sent by the member themselves, once for each settlement, and is not decided yet', async () => {
    const { db, joined } = await village();
    const [ana, iva] = [await joined(), await joined()];
    const send = (more: object = {}) =>
      db.withViewer(ana, (tx) =>
        tx.stewardApplication.createMany({
          data: { ...application(ana.id), ...more },
          skipDuplicates: true,
        }),
      );
    await expect(send({ memberId: iva.id })).rejects.toThrow('row-level security');
    await expect(send({ state: 'accepted' })).rejects.toThrow('row-level security');
    expect(await send()).toEqual({ count: 1 });
    expect(await send()).toEqual({ count: 0 });
  });

  it('is never decided by whoever sent it', async () => {
    const { db, joined } = await village();
    const ana = await joined();
    const decide = (by: string) =>
      db.admin.query(
        `UPDATE steward_application SET state = 'accepted', shown_as = NULL, decided_at = now(), decided_by = $1`,
        [by],
      );
    await db.withViewer(ana, (tx) =>
      tx.stewardApplication.createMany({ data: application(ana.id) }),
    );
    await expect(decide(ana.id)).rejects.toThrow('steward_application_is_not_decided_by_oneself');
    await decide(randomUUID());
  });

  it('goes a year after the decision, and one that waits stays', async () => {
    const { db, joined } = await village();
    const [waiting, late, old] = [await joined(), await joined(), await joined()];
    const decided = (days: number) =>
      `now() - interval '${days} days', 'declined', now() - interval '${days} days',
        gen_random_uuid(), 'Мястото си има пазител.'`;
    for (const [{ id }, rest] of [
      [waiting, `now() - interval '900 days', 'waiting', NULL, NULL, NULL`],
      [late, decided(364)],
      [old, decided(366)],
    ] as const) {
      await db.admin.query(
        `INSERT INTO steward_application (id, member_id, settlement, why, sent_at, state, decided_at,
           decided_by, reason) VALUES ($1, $1, '1', 'Родът ми е оттам и ходя всяко лято.', ${rest})`,
        [id],
      );
    }
    await db.deliveries.tidy();
    const { rows } = await db.admin.query<{ id: string }>('SELECT id FROM steward_application');
    expect(rows.map(({ id }) => id).toSorted()).toEqual([waiting.id, late.id].toSorted());
  });
});
