import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eraseMember, holdMember } from '../src/index.ts';
import { emailOf, nameOf, PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

type Row = Readonly<Record<string, unknown>>;

interface Sender {
  readonly name: string | null;
  readonly email: string | null;
}

const DAY = 24 * 60 * 60 * 1000;

/** A member with something in the archive, and somebody else who says what is wrong with it. */
async function world() {
  const db = await testDatabase();
  const ana = newMember();
  const visitor = newMember();
  await PLANTERS['archive_file']?.(db, ana);
  const { rows } = await db.admin.query<{ id: string }>('SELECT id FROM archive_item');
  const item = String(rows[0]?.id);
  const report = async (more: Row = {}) => {
    const row: Row = {
      ...{ id: randomUUID(), created_at: new Date(), item_id: item, member_id: ana.id },
      ...{ kind: 'alive', explanation: 'Момичето отляво е жива.', language: 'bg' },
      ...{ name: nameOf(visitor), email: emailOf(visitor), hid_at: new Date(), ...more },
    };
    const names = Object.keys(row);
    const places = names.map((_, index) => `$${String(index + 1)}`);
    await db.admin.query(
      `INSERT INTO report (${names.join(', ')}) VALUES (${places.join(', ')})`,
      Object.values(row),
    );
  };
  const senders = async () => (await db.admin.query<Sender>('SELECT name, email FROM report')).rows;
  return { db, ana, visitor, report, senders };
}

describe('a report about an item', () => {
  it('is explained, and hides an item only when somebody in it is alive', async () => {
    const { report } = await world();
    for (const [wrong, constraint] of [
      [{ explanation: 'Не е.' }, 'report_is_explained'],
      [{ explanation: 'а'.repeat(2001) }, 'report_is_explained'],
      [{ email: 'Ana@example.org' }, 'report_email_is_lower'],
      [{ kind: 'mistake' }, 'report_hides_only_the_living'],
      [{ member_id: randomUUID() }, 'report_item_id_member_id_fkey'],
    ] as const) {
      await expect(report(wrong), constraint).rejects.toMatchObject({ constraint });
    }
    await report();
    await report({ kind: 'mistake', hid_at: null, name: null, email: null });
  });

  it('is read by nobody with their own rights, and stays as it was written', async () => {
    const { db, ana, visitor, report } = await world();
    await report();
    for (const viewer of [ana.id, visitor.id, undefined]) {
      await expect(db.as('rodnapamet_app', viewer, 'SELECT id FROM report')).rejects.toThrow(
        'permission denied',
      );
    }
    for (const change of [
      'explanation = name',
      "kind = 'other'",
      'item_id = id',
      'hid_at = now()',
    ]) {
      await expect(
        db.as('rodnapamet_system', undefined, `UPDATE report SET ${change}`),
        change,
      ).rejects.toThrow('permission denied');
    }
    await db.as('rodnapamet_system', undefined, 'UPDATE report SET acknowledged_at = now()');
  });

  it('forgets who sent it when they leave, and goes with the contributor', async () => {
    const { db, ana, visitor, report, senders } = await world();
    const other = { name: 'Друг човек', email: 'drug@example.org' };
    await PLANTERS['member']?.(db, visitor);
    await report();
    await report(other);
    const leave = ({ id }: { readonly id: string }) =>
      db.withSystem('Test', async (tx) => {
        const held = await holdMember(tx, { id });
        if (held) await eraseMember(tx, held, new Date());
      });

    await leave(visitor);
    const left = await senders();
    expect(left).toHaveLength(2);
    expect(left).toEqual(expect.arrayContaining([{ name: null, email: null }, other]));
    await leave(ana);
    expect(await senders()).toEqual([]);
  });

  it('is forgotten a year after the item was removed', async () => {
    const { db, report, senders } = await world();
    await report({ created_at: new Date(Date.now() - 800 * DAY) });
    await db.deliveries.tidy();
    expect(await senders()).toHaveLength(1);
    const leftAfter = async (days: number) => {
      const then = new Date(Date.now() - days * DAY);
      await db.admin.query(`UPDATE archive_item SET state = 'removed', changed_at = $1`, [then]);
      await db.deliveries.tidy();
      return (await senders()).length;
    };
    expect(await leftAfter(364)).toBe(1);
    expect(await leftAfter(366)).toBe(0);
  });
});
