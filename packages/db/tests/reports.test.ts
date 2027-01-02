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
/** Two of our team. */
const IVA = randomUUID();
const PETAR = randomUUID();

const answered = (on: Date): Row => ({
  ...{ answered_at: on, answered_by: IVA, outcome: 'unfounded' },
  answer: 'Проверихме. Починала е през 1951 г.',
});

const objected = (on: Date): Row => ({
  ...{ objected_at: on, objection: 'Това е сестра ѝ, а тя е жива.' },
});

const reconsidered = (on: Date): Row => ({
  ...{ reconsidered_at: on, reconsidered_by: PETAR, final_outcome: 'not_shown' },
  final_answer: 'Така е. Вече не се вижда.',
});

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

  it('is forgotten a year after our last answer, and never while it waits for us', async () => {
    const { db, report, senders } = await world();
    const ago = (days: number) => new Date(Date.now() - days * DAY);
    const sent = { created_at: ago(900) };
    const first = { ...sent, ...answered(ago(800)) };
    await report({ ...sent, email: 'waits@example.org' });
    await report({ ...first, email: 'objects@example.org', ...objected(ago(700)) });
    for (const [days, name] of [
      [364, 'late'],
      [366, 'early'],
    ] as const) {
      await report({ ...sent, ...answered(ago(days)), email: `answer.${name}@example.org` });
      const twice = { ...first, ...objected(ago(700)), ...reconsidered(ago(days)) };
      await report({ ...twice, email: `final.${name}@example.org` });
    }
    await db.deliveries.tidy();
    expect((await senders()).map(({ email }) => email).toSorted()).toEqual([
      'answer.late@example.org',
      'final.late@example.org',
      'objects@example.org',
      'waits@example.org',
    ]);
  });
});

describe('our answer to a report', () => {
  const on = (day: number) => new Date(Date.UTC(2027, 0, day));
  const sent = { created_at: on(1) };

  it('is whole, explained, and not given by whoever brought the item', async () => {
    const { ana, report } = await world();
    const whole = { ...sent, ...answered(on(2)) };
    for (const [wrong, constraint] of [
      [{ ...whole, answer: null }, 'report_is_answered_whole'],
      [{ ...whole, answered_by: null }, 'report_is_answered_whole'],
      [{ ...whole, outcome: null }, 'report_is_answered_whole'],
      [{ ...whole, answer: 'Не е.' }, 'report_answer_has_a_few_words'],
      [{ ...whole, answer: 'а'.repeat(1001) }, 'report_answer_has_a_few_words'],
      [{ ...whole, answered_by: ana.id }, 'report_is_not_answered_by_the_contributor'],
    ] as const) {
      await expect(report(wrong), constraint).rejects.toMatchObject({ constraint });
    }
    await report(whole);
  });

  it('can be objected to while the item stays, and then somebody else decides', async () => {
    const { ana, report } = await world();
    const first = { ...sent, ...answered(on(2)) };
    const again = { ...first, ...objected(on(3)) };
    const whole = { ...again, ...reconsidered(on(4)) };
    for (const [wrong, constraint] of [
      [{ ...sent, ...objected(on(3)) }, 'report_is_objected_to_when_it_stays'],
      [{ ...again, outcome: 'not_shown' }, 'report_is_objected_to_when_it_stays'],
      [{ ...again, objected_at: on(1) }, 'report_is_objected_to_when_it_stays'],
      [{ ...again, objection: null }, 'report_is_objected_to_whole'],
      [{ ...again, objection: 'Не.' }, 'report_objection_has_a_few_words'],
      [{ ...first, ...reconsidered(on(4)) }, 'report_is_reconsidered_after_the_objection'],
      [{ ...whole, reconsidered_at: on(2) }, 'report_is_reconsidered_after_the_objection'],
      [{ ...whole, final_answer: null }, 'report_is_reconsidered_whole'],
      [{ ...whole, final_answer: 'Да.' }, 'report_final_answer_has_a_few_words'],
      [{ ...whole, reconsidered_by: IVA }, 'report_is_reconsidered_by_another'],
      [{ ...whole, reconsidered_by: ana.id }, 'report_is_reconsidered_by_another'],
    ] as const) {
      await expect(report(wrong), constraint).rejects.toMatchObject({ constraint });
    }
    await report(whole);
  });

  it('says since when a report waits for us', async () => {
    const { db, report } = await world();
    const first = { ...sent, ...answered(on(2)) };
    const again = { ...first, ...objected(on(3)) };
    for (const [row, since] of [
      [sent, on(1)],
      [first, null],
      [again, on(3)],
      [{ ...again, ...reconsidered(on(4)) }, null],
    ] as const) {
      await report(row);
      const { rows } = await db.admin.query('DELETE FROM report RETURNING waiting_since AS since');
      expect(rows).toEqual([{ since }]);
    }
  });
});
