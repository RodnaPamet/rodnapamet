import { randomUUID } from 'node:crypto';
import { canMove, ITEM_STATES, MOVERS, type ItemState, type Member } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const WHOLE = `title = 'Жътва', holder = 'contributor', rights = 'own_work', shows_living = false,
  sent_at = now()`;
const COLUMNS = `id, member_id, kind, state, title, holder, rights, shows_living, begun_at, changed_at,
  sent_at, published_at`;

/** An item in any state, written past all rules. */
async function itemOf(db: TestDatabase, member: Member, state: ItemState): Promise<string> {
  const id = randomUUID();
  const content =
    state === 'removed' ? 'NULL, NULL, NULL, NULL' : `'Жътва', 'relative', 'own_work', false`;
  await db.admin.query(
    `INSERT INTO archive_item (${COLUMNS})
     VALUES ($1, $2, 'photo', $3, ${content}, now(), now(), now(), now())`,
    [id, member.id, state],
  );
  return id;
}

async function world(state: ItemState = 'draft') {
  const db = await testDatabase();
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  await plantSettlements(db, '1');
  const id = await itemOf(db, member, state);
  const asMember = (sql: string, who = member.id) => db.as('rodnapamet_app', who, sql);
  const asSystem = (sql: string) => db.as('rodnapamet_system', undefined, sql);
  const mention = (columns = '', values = '', by = member.id, item = id) =>
    `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by ${columns})
     VALUES ('${randomUUID()}', '${item}', '${member.id}', 'shown', 'баба Гана', 'deceased', '${by}' ${values})`;
  const place = `INSERT INTO archive_item_settlement (item_id, member_id, settlement)
    VALUES ('${id}', '${member.id}', '1')`;
  const kept = async () => {
    const { rows } = await db.admin.query<Record<string, unknown>>(
      `SELECT *, (SELECT count(*)::int FROM person_mention WHERE item_id = item.id) AS mentions,
         (SELECT count(*)::int FROM archive_item_settlement WHERE item_id = item.id) AS places
       FROM archive_item AS item WHERE id = $1`,
      [id],
    );
    return rows[0];
  };
  return { db, member, id, asMember, asSystem, mention, place, kept };
}

describe('the state of an item', () => {
  it('changes in the database exactly as canMove() says', async () => {
    const { db, member, asMember, asSystem } = await world();
    const roles = [
      { run: asMember, movers: MOVERS.filter((mover) => mover === 'contributor') },
      { run: asSystem, movers: MOVERS.filter((mover) => mover !== 'contributor') },
    ];
    for (const { run, movers } of roles) {
      for (const from of ITEM_STATES) {
        for (const to of ITEM_STATES.filter((state) => state !== from)) {
          const id = await itemOf(db, member, from);
          const change = run(`UPDATE archive_item SET state = '${to}' WHERE id = '${id}'`);
          const isDone = await change.then(
            ({ rowCount }) => rowCount === 1,
            (error: unknown) => {
              expect(error, `${from} to ${to}`).toMatchObject({ code: '23001' });
              return false;
            },
          );
          const isAllowed = movers.some((mover) => canMove(mover, from, to));
          expect(isDone, `${movers.join()}: ${from} to ${to}`).toBe(isAllowed);
        }
      }
    }
  });

  it.each(['title', 'holder', 'rights', 'shows_living', 'sent_at'])(
    'does not leave the draft without %s',
    async (column) => {
      const { id, asMember } = await world();
      await asMember(`UPDATE archive_item SET ${WHOLE} WHERE id = '${id}'`);
      await asMember(`UPDATE archive_item SET ${column} = NULL WHERE id = '${id}'`);

      const send = asMember(`UPDATE archive_item SET state = 'uploaded' WHERE id = '${id}'`);

      await expect(send).rejects.toThrow('archive_item_is_whole_when_sent');
    },
  );

  it.each([
    `date_edtf = '1935', earliest = '1935-01-01'`,
    `holder = 'institution'`,
    `institution = 'Читалището'`,
    `rights = 'expired'`,
    `rights = 'permission'`,
    `kind = 'audio'`,
  ])('does not leave the draft with only %s', async (content) => {
    const { id, asMember } = await world();
    await asMember(`UPDATE archive_item SET ${content} WHERE id = '${id}'`);

    const send = asMember(`UPDATE archive_item SET state = 'uploaded' WHERE id = '${id}'`);

    await expect(send).rejects.toThrow('archive_item_is_whole_when_sent');
  });
});

describe('an item that is removed', () => {
  it.each(['asMember', 'asSystem'] as const)('keeps nothing but its number (%s)', async (who) => {
    const { [who]: run, asMember, id, mention, place, kept } = await world();
    await asMember(place);
    await asMember(mention());
    await asMember(`UPDATE archive_item SET ${WHOLE}, date_edtf = '1935', dated = 'около 1935',
      earliest = '1935-01-01', latest = '1935-12-31', calendar = 'julian',
      description = 'Край реката', source = 'Леля', rights_note = 'Мое', language = 'bg'
      WHERE id = '${id}'`);
    expect(await kept()).toMatchObject({ mentions: 1, places: 1, calendar: 'julian' });

    await run(`UPDATE archive_item SET state = 'removed' WHERE id = '${id}'`);
    await run(`DELETE FROM person_mention WHERE item_id = '${id}'`);
    await run(`DELETE FROM archive_item_settlement WHERE item_id = '${id}'`);

    const left = Object.entries((await kept()) ?? {}).filter(([, value]) => value !== null);
    expect(Object.fromEntries(left)).toEqual({
      ...{ id, member_id: expect.any(String) as string, kind: 'photo', state: 'removed' },
      ...{ watched: false, mentions: 0, places: 0 },
      begun_at: expect.any(Date) as Date,
      changed_at: expect.any(Date) as Date,
      sent_at: expect.any(Date) as Date,
      published_at: expect.any(Date) as Date,
    });
  });

  it('goes with everything about it when the member leaves', async () => {
    const { db, member, asMember, mention, place, kept } = await world();
    await asMember(place);
    await asMember(mention());

    await db.admin.query('DELETE FROM member WHERE id = $1', [member.id]);

    expect(await kept()).toBeUndefined();
    const { rows } = await db.admin.query(
      `SELECT FROM person_mention UNION ALL SELECT FROM archive_item_settlement`,
    );
    expect(rows).toEqual([]);
  });
});

describe('the contributor', () => {
  it.each(ITEM_STATES.filter((state) => state !== 'draft'))(
    'changes nothing of an item that is %s',
    async (state) => {
      const { id, asMember, mention, place } = await world(state);
      const set = (what: string) => asMember(`UPDATE archive_item SET ${what} WHERE id = '${id}'`);

      await expect(set(`description = 'Друго'`)).rejects.toThrow('Only a draft can be changed');
      await expect(asMember(mention())).rejects.toThrow('row-level security');
      await expect(asMember(place)).rejects.toThrow('row-level security');
    },
  );

  it('cannot take somebody out of an item that others look at', async () => {
    const { db, id, asMember, mention, place, kept } = await world();
    await asMember(mention());
    await asMember(place);
    await db.admin.query(`UPDATE archive_item SET ${WHOLE} WHERE id = $1`, [id]);
    await asMember(`UPDATE archive_item SET state = 'uploaded' WHERE id = '${id}'`);

    await asMember('DELETE FROM person_mention');
    await asMember('DELETE FROM archive_item_settlement');
    await asMember('UPDATE person_mention SET second = 4');

    expect(await kept()).toMatchObject({ mentions: 1, places: 1 });
    const { rows } = await db.admin.query('SELECT second FROM person_mention');
    expect(rows).toEqual([{ second: null }]);
  });

  it('cannot say what others say', async () => {
    const { id, asMember, mention } = await world();
    const other = randomUUID();
    const calendar = `UPDATE archive_item SET calendar_by = '${other}' WHERE id = '${id}'`;

    await expect(asMember(mention('', '', other))).rejects.toThrow('row-level security');
    await expect(asMember(calendar)).rejects.toThrow('permission denied');
    await expect(asMember(mention(', confirmed_by', `, '${other}'`))).rejects.toThrow(
      'permission denied',
    );
    await expect(asMember('SELECT watched FROM archive_item')).rejects.toThrow('permission denied');
    await expect(asMember('SELECT person FROM person_mention')).rejects.toThrow(
      'permission denied',
    );
  });

  it('is the only member who sees it, and the only one who adds to it', async () => {
    const { db, id, asMember, mention, place } = await world();
    await asMember(mention());
    await asMember(place);
    const other = newMember();
    await PLANTERS['member']?.(db, other);

    for (const table of ['archive_item', 'person_mention', 'archive_item_settlement']) {
      const ids = `SELECT member_id FROM ${table}`;
      expect((await asMember(ids)).rows, table).toHaveLength(1);
      expect((await asMember(ids, other.id)).rows, table).toEqual([]);
      expect((await db.as('rodnapamet_app', undefined, ids)).rows, table).toEqual([]);
    }
    const change = `UPDATE archive_item SET title = 'Мое' WHERE id = '${id}'`;
    expect((await asMember(change, other.id)).rowCount).toBe(0);
    await expect(asMember(mention('', '', other.id), other.id)).rejects.toThrow(
      'row-level security',
    );
    const theirs = `INSERT INTO archive_item_settlement (item_id, member_id, settlement)
      VALUES ('${id}', '${other.id}', '1')`;
    await expect(asMember(theirs, other.id)).rejects.toThrow('row-level security');
  });

  it('has decided the calendar of a date only if it is their date', async () => {
    const { member, id, asMember, asSystem, kept } = await world();
    const set = (what: string) => asMember(`UPDATE archive_item SET ${what} WHERE id = '${id}'`);
    const by = async () => (await kept())?.['calendar_by'];

    await set(`date_edtf = '1903-05', earliest = '1903-05-01', calendar = 'unknown'`);
    expect(await by()).toBe(member.id);

    const team = randomUUID();
    await asSystem(`UPDATE archive_item SET calendar = 'julian', calendar_by = '${team}'`);
    await set(`title = 'Жътва край реката'`);
    expect(await by()).toBe(team);

    await set(`dated = 'май 1903', ${WHOLE}`);
    await set(`state = 'uploaded'`);
    await set(`state = 'draft'`);
    expect(await by()).toBe(team);

    await set(`date_edtf = '1904-05'`);
    expect(await by()).toBe(member.id);

    await set(`calendar = NULL`);
    expect(await by()).toBeNull();
  });

  it('begins with a draft', async () => {
    const { member, asMember } = await world();
    const begin = (state: ItemState) =>
      asMember(`INSERT INTO archive_item (id, member_id, kind, state, begun_at, changed_at)
        VALUES ('${randomUUID()}', '${member.id}', 'book', '${state}', now(), now())`);

    expect((await begin('draft')).rowCount).toBe(1);
    await expect(begin('removed')).rejects.toThrow('row-level security');
  });
});

describe('what an item can hold', () => {
  it.each([
    [`earliest = '1935-01-01'`, 'can_be_sorted_by_its_date'],
    [`date_edtf = '1935'`, 'can_be_sorted_by_its_date'],
    [`date_edtf = '1935', earliest = '1935-02-01', latest = '1935-01-01'`, 'dates_are_in_order'],
    [`calendar = 'julian'`, 'calendar_is_decided_by_somebody'],
    [`title = 'Ох'`, 'texts_fit'],
    [`description = ''`, 'texts_fit'],
    [`language = 'Български'`, 'language_is_a_code'],
  ])('is not %s', async (content, constraint) => {
    const { id, asMember } = await world();

    const change = asMember(`UPDATE archive_item SET ${content} WHERE id = '${id}'`);

    await expect(change).rejects.toThrow(`archive_item_${constraint}`);
  });

  it.each([
    [', born_in, died_in', ', 1950, 1940', 'years_are_in_order'],
    [', x', ', 10', 'is_at_one_place'],
    [', x, y, second', ', 10, 10, 10', 'is_at_one_place'],
    [', x, y', ', 1001, 10', 'is_at_one_place'],
  ])('has nobody with%s of%s', async (columns, values, constraint) => {
    const { asMember, mention } = await world();

    await expect(asMember(mention(columns, values))).rejects.toThrow(
      `person_mention_${constraint}`,
    );
  });

  it('has nobody who lives and has died, or whose death one person confirms to themselves', async () => {
    const { db, member, asMember, asSystem, mention } = await world();
    await asMember(mention(', died_in', ', 1950'));
    const living = db.admin.query(`UPDATE person_mention SET declared = 'living'`);
    await expect(living).rejects.toThrow('person_mention_has_died');

    const confirm = (by: string) => asSystem(`UPDATE person_mention SET confirmed_by = '${by}'`);

    await expect(confirm(member.id)).rejects.toThrow('person_mention_is_confirmed_by_another');
    expect((await confirm(randomUUID())).rowCount).toBe(1);
  });
});
