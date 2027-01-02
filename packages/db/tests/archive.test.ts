import { randomUUID } from 'node:crypto';
import {
  canFileMove,
  canMove,
  FILE_FAULTS,
  FILE_STATES,
  ITEM_STATES,
  MOVERS,
  VISITOR,
  type FileState,
  type ItemState,
  type Member,
} from '@rodnapamet/domain';
import { describe, expect, it, vi } from 'vitest';
import { fileToShow, holdStorage, publishedItemWith } from '../src/index.ts';
import { PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const WHOLE = `title = 'Жътва', holder = 'contributor', rights = 'own_work', shows_living = false,
  sent_at = now()`;
const COVERED = `covered_at = now(), covered_for = '{living_person,personal_number}'`;
const COLUMNS = `id, member_id, kind, state, title, holder, rights, shows_living, begun_at, changed_at,
  sent_at, published_at, watched`;

const FILE_COLUMNS = 'id, item_id, member_id, position, type, size, fingerprint';

/** An item in any state, written past all rules. What we have hidden is looked at again, as all that we take down. */
async function itemOf(db: TestDatabase, member: Member, state: ItemState): Promise<string> {
  const id = randomUUID();
  const content =
    state === 'removed' ? 'NULL, NULL, NULL, NULL' : `'Жътва', 'relative', 'own_work', false`;
  await db.admin.query(
    `INSERT INTO archive_item (${COLUMNS})
     VALUES ($1, $2, 'photo', $3, ${content}, now(), now(), now(), now(), ${String(state === 'hidden')})`,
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
    const { [who]: run, asMember, asSystem, id, mention, place, kept } = await world();
    await asMember(place);
    await asMember(mention());
    await asSystem(`UPDATE archive_item SET ${COVERED}`);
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

  it('names only a giver who has agreed to them, and none for what is removed', async () => {
    const { db, member, id, asMember, asSystem, kept } = await world();
    const other = newMember();
    await PLANTERS['member']?.(db, other);
    const consent = async (purpose: string, takenBy: string) => {
      const given = randomUUID();
      await db.admin.query(
        `INSERT INTO consent (id, member_id, taken_by, purpose, thing_id, text_version, language, way, given_at)
         VALUES ($1, $2, $3, $4, $5, 1, 'bg', 'spoken', now())`,
        [given, newMember().id, takenBy, purpose, purpose === 'photo' ? id : null],
      );
      return given;
    };
    const names = (giver: string) =>
      asMember(`UPDATE archive_item SET giver = '${giver}' WHERE id = '${id}'`);
    const own = await consent('lent', member.id);
    const others = [
      await consent('lent', other.id),
      await consent('photo', member.id),
      randomUUID(),
    ];

    await names(own);
    for (const giver of others)
      await expect(names(giver)).rejects.toThrow('Nobody has given this to the member');
    expect(await kept()).toMatchObject({ giver: own });

    await asSystem(`UPDATE archive_item SET state = 'removed' WHERE id = '${id}'`);
    expect(await kept()).toMatchObject({ giver: null });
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

describe('an item of which we have covered a part', () => {
  it('says when and for which reasons, and only we say it', async () => {
    const { asMember, asSystem, kept } = await world('in_review');
    const cover = (by: typeof asSystem, when: string, reasons: string) =>
      by(`UPDATE archive_item SET covered_at = ${when}, covered_for = ${reasons}`);

    await expect(cover(asMember, 'now()', `'{living_person}'`)).rejects.toMatchObject({
      code: '42501',
    });
    for (const [when, reasons] of [
      ['now()', 'NULL'],
      ['now()', `'{}'`],
      ['NULL', `'{living_person}'`],
      ['now()', `'{living_person,double}'`],
    ] as const) {
      await expect(cover(asSystem, when, reasons), reasons).rejects.toThrow(
        'archive_item_is_covered_for_a_reason',
      );
    }
    await asSystem(`UPDATE archive_item SET ${COVERED}`);
    expect(await kept()).toMatchObject({
      covered_at: expect.any(Date) as Date,
      covered_for: '{living_person,personal_number}',
    });
    expect((await asMember('SELECT covered_at, covered_for FROM archive_item')).rowCount).toBe(1);
  });
});

describe('a file of an item', () => {
  /** A file in any state, written past all rules. */
  async function withFile(state: FileState = 'awaited', of: ItemState = 'draft') {
    const all = await world(of);
    const plant = async (its: FileState, item = all.id) => {
      const id = randomUUID();
      const arrived = its === 'awaited' ? 'NULL' : 'now()';
      const checked = canFileMove('arrived', its) ? 'now()' : 'NULL';
      await all.db.admin.query(
        `INSERT INTO archive_file (${FILE_COLUMNS}, state, begun_at, touched_at, arrived_at, checked_at,
           fault)
         VALUES ($1, $2, $3, 1, 'image/jpeg', 1000, sha256(uuid_send($1)), $4, now(),
           now(), ${arrived}, ${checked}, ${its === 'refused' ? "'film'" : 'NULL'})`,
        [id, item, all.member.id, its],
      );
      return id;
    };
    const stateOf = async (id: string) =>
      (
        await all.db.admin.query<{ state: FileState }>(
          `SELECT state FROM archive_file WHERE id = $1`,
          [id],
        )
      ).rows[0]?.state;
    return { ...all, plant, stateOf, file: await plant(state) };
  }

  /** What the member's browser announces. */
  const add = (item: string, member: string, { state = 'awaited', digit = 'a' } = {}) =>
    `INSERT INTO archive_file (${FILE_COLUMNS}, state, begun_at, touched_at)
     VALUES ('${randomUUID()}', '${item}', '${member}', 1, 'image/jpeg', 1000,
       decode(repeat('${digit}', 64), 'hex'), '${state}', now(), now())`;

  it('changes its state exactly as canFileMove() says, and each of us only their part', async () => {
    const { asMember, asSystem, plant, stateOf } = await withFile();
    const roles = [
      { run: asMember, isTheirs: (from: FileState) => from === 'awaited' },
      { run: asSystem, isTheirs: (from: FileState) => from !== 'awaited' },
    ];
    for (const { run, isTheirs } of roles) {
      for (const from of FILE_STATES) {
        for (const to of FILE_STATES.filter((state) => state !== from)) {
          const id = await plant(from);
          const fault = to === 'refused' ? `'broken'` : 'NULL';
          const times =
            run === asMember
              ? `arrived_at = now()`
              : `checked_at = coalesce(checked_at, now()), fault = ${fault}`;
          // What a role cannot see it does not change, and what it may not write is an error.
          await run(`UPDATE archive_file SET state = '${to}', ${times} WHERE id = '${id}'`).catch(
            () => undefined,
          );
          const expected = canFileMove(from, to) && isTheirs(from) ? to : from;
          expect(await stateOf(id), `${from} to ${to}`).toBe(expected);
        }
      }
    }
  });

  it('is added only to a draft of the same member, and before it has arrived', async () => {
    const { db, id, member, asMember } = await withFile();
    const other = newMember();
    await PLANTERS['member']?.(db, other);
    const sent = await itemOf(db, member, 'in_review');

    await asMember(add(id, member.id));

    for (const [refused, who] of [
      [add(id, member.id, { state: 'arrived', digit: 'b' }), member],
      [add(sent, member.id), member],
      [add(id, member.id, { digit: 'c' }), other],
      [add(id, other.id), other],
    ] as const) {
      await expect(asMember(refused, who.id)).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('is in an item only once, but can be in two items', async () => {
    const { db, id, member, asMember } = await withFile();
    const second = await itemOf(db, member, 'draft');

    await asMember(add(id, member.id));
    await asMember(add(second, member.id));

    await expect(asMember(add(id, member.id))).rejects.toMatchObject({ code: '23505' });
  });

  it.each(ITEM_STATES)(
    'is taken out by the member as long as nobody looks at it: %s',
    async (state) => {
      const { file, asMember, stateOf } = await withFile('arrived', state);

      await asMember(`DELETE FROM archive_file WHERE id = '${file}'`);

      const isGone = ['draft', 'removed'].includes(state);
      expect(await stateOf(file)).toBe(isGone ? undefined : 'arrived');
    },
  );

  it('is seen and touched by nobody but the member', async () => {
    const { file, asMember, stateOf } = await withFile();
    const other = newMember().id;

    expect((await asMember('SELECT id FROM archive_file')).rowCount).toBe(1);
    expect((await asMember('SELECT id FROM archive_file', other)).rowCount).toBe(0);
    for (const act of ['UPDATE archive_file SET touched_at = now()', 'DELETE FROM archive_file']) {
      expect((await asMember(act, other)).rowCount).toBe(0);
    }
    expect(await stateOf(file)).toBe('awaited');
  });

  it('never becomes another one', async () => {
    const { asMember, asSystem } = await withFile();
    for (const change of [`size = 5`, `fingerprint = sha256('')`]) {
      for (const run of [asMember, asSystem]) {
        await expect(run(`UPDATE archive_file SET ${change}`)).rejects.toMatchObject({
          code: '42501',
        });
      }
    }
  });

  it('is of the kind that our programs see in it, and the member has no say in that', async () => {
    const { file, asMember, asSystem } = await withFile('arrived');
    const say = `UPDATE archive_file SET type = 'image/png'`;

    for (const run of [asMember, asSystem]) {
      await expect(run(say), 'without a check').rejects.toMatchObject({ code: '42501' });
    }

    const checked = `${say}, state = 'ready', checked_at = now() WHERE id = '${file}'`;
    expect((await asSystem(checked)).rowCount).toBe(1);
  });

  it('is refused for a reason, and only then', async () => {
    const { asMember, asSystem, plant } = await withFile('arrived');
    const refuse = (more: string) =>
      asSystem(`UPDATE archive_file SET checked_at = now(), ${more} WHERE state = 'arrived'`);

    for (const wrong of [`state = 'refused'`, `state = 'ready', fault = 'film'`]) {
      await expect(refuse(wrong)).rejects.toThrow('archive_file_is_refused_for_a_reason');
    }
    await expect(asMember(`UPDATE archive_file SET fault = 'film'`)).rejects.toMatchObject({
      code: '42501',
    });

    for (const fault of FILE_FAULTS) {
      await plant('arrived');
      await refuse(`state = 'refused', fault = '${fault}'`);
    }
  });

  it('is measured once, by our programs, and only if it stays', async () => {
    const { asMember, asSystem, plant } = await withFile('arrived');
    const write = (run: typeof asSystem, id: string, more: string) =>
      run(`UPDATE archive_file SET checked_at = now(), ${more} WHERE id = '${id}'`);
    const wave = `wave = '\\x00ff'`;

    for (const good of ['width = 900, height = 600', `seconds = 0, ${wave}`, 'width = NULL'])
      expect(
        (await write(asSystem, await plant('arrived'), `state = 'ready', ${good}`)).rowCount,
      ).toBe(1);
    for (const bad of [
      ...['width = 900', 'height = 600', 'width = 0, height = 5', 'width = 5, height = -5'],
      ...['seconds = 5', wave, `seconds = -1, ${wave}`, `seconds = 5, wave = ''`],
      ...[`width = 5, height = 5, seconds = 5, ${wave}`],
    ]) {
      const one = write(asSystem, await plant('arrived'), `state = 'ready', ${bad}`);
      await expect(one, bad).rejects.toThrow('archive_file_measures_fit');
    }
    const refused = `state = 'refused', fault = 'broken', width = 5, height = 5`;
    await expect(write(asSystem, await plant('arrived'), refused)).rejects.toThrow('when_ready');
    await expect(
      asMember(`UPDATE archive_file SET width = 5, height = 5`),
      'the member',
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('is shown to everybody while its item is published, and to its member always', async () => {
    const { db, member, file, asSystem, plant } = await withFile('ready', 'published');
    const seen = (id: string, as?: string) =>
      db.withViewer(as ? { kind: 'member', id: as } : VISITOR, (tx) => fileToShow(tx, id));
    const empty = { seconds: null, hidden: [], muted: [], pages: null };
    const measures = { width: 900, height: 600, ...empty };
    await db.admin.query('UPDATE archive_file SET width = 900, height = 600');

    expect(await seen(file)).toEqual({ ...measures, isOwn: false });
    expect(await seen(file, newMember().id)).toEqual({ ...measures, isOwn: false });
    expect(await seen(file, member.id)).toEqual({ ...measures, isOwn: true });
    for (const state of ['awaited', 'arrived', 'refused'] as const)
      expect(await seen(await plant(state), member.id), state).toBeUndefined();
    expect(await seen(randomUUID(), member.id)).toBeUndefined();

    await asSystem(`UPDATE archive_item SET state = 'hidden'`);
    expect(await seen(file)).toBeUndefined();
    expect(await seen(file, newMember().id)).toBeUndefined();
    expect(await seen(file, member.id)).toMatchObject({ isOwn: true });
  });

  it('has pages if it is a book, and each is shown to whoever may see the book', async () => {
    const { db, member, asMember, asSystem, plant } = await withFile('arrived', 'published');
    const book = await plant('arrived');
    const draw = (run: typeof asSystem, number: number, file = book) =>
      run(
        `INSERT INTO archive_page (file_id, number, width, height)
         VALUES ('${file}', ${number}, ${900 + number}, 1200)`,
      );
    const count = (pages: number, more = '') =>
      asSystem(
        `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 901, height = 1200,
           pages = ${pages}${more} WHERE id = '${book}'`,
      );
    const seen = (page?: number, as?: string) =>
      db.withViewer(as ? { kind: 'member', id: as } : VISITOR, (tx) => fileToShow(tx, book, page));

    await draw(asSystem, 1);
    await draw(asSystem, 2);
    expect(await seen(1, member.id), 'before it is ready').toBeUndefined();
    await expect(draw(asMember, 3)).rejects.toMatchObject({ code: '42501' });
    await expect(draw(asSystem, 2)).rejects.toMatchObject({ code: '23505' });
    for (const wrong of [0, 2001])
      await expect(draw(asSystem, wrong), `${wrong}`).rejects.toThrow('archive_page_has_a_place');
    for (const wrong of [0, 2001])
      await expect(count(wrong), `${wrong}`).rejects.toThrow('archive_file_counts_pages');

    await count(2);
    await expect(draw(asSystem, 3), 'once it is ready').rejects.toMatchObject({ code: '42501' });
    const whole = { seconds: null, hidden: [], muted: [], pages: 2 };
    expect(await seen()).toEqual({ ...whole, width: 901, height: 1200, isOwn: false });
    expect(await seen(2)).toEqual({ ...whole, width: 902, height: 1200, isOwn: false });
    expect(await seen(2, member.id)).toMatchObject({ width: 902, isOwn: true });
    for (const page of [0, 3]) expect(await seen(page, member.id), `${page}`).toBeUndefined();
    await expect(
      db.admin.query(`UPDATE archive_file SET hidden = '{100,100,200,200}' WHERE id = $1`, [book]),
    ).rejects.toThrow('archive_file_counts_pages');

    await asSystem(`UPDATE archive_item SET state = 'hidden'`);
    expect(await seen(2)).toBeUndefined();
    expect(await seen(2, member.id)).toMatchObject({ isOwn: true });
    await db.admin.query('DELETE FROM archive_file WHERE id = $1', [book]);
    expect((await db.admin.query('SELECT FROM archive_page')).rowCount).toBe(0);
  });

  it('has no second page if it is not a book', async () => {
    const { db, member, file } = await withFile('ready', 'published');
    const page = (number: number) =>
      db.withViewer({ kind: 'member', id: member.id }, (tx) => fileToShow(tx, file, number));
    expect(await page(1)).toMatchObject({ pages: null });
    expect(await page(2)).toBeUndefined();
  });

  describe('with something written on it', () => {
    const wish = (reading: string) => `UPDATE archive_file SET reading = ${reading}`;
    const write = (file: string, page = 1) =>
      `INSERT INTO archive_text (file_id, page, body, hides_number)
       VALUES ('${file}', ${String(page)}, 'Мила мамо', false)`;

    /** A page that we have looked at. */
    async function withPage() {
      const all = await withFile('ready', 'published');
      await all.db.admin.query('UPDATE archive_file SET width = 900, height = 600');
      return all;
    }

    it('is read by us only when somebody has asked for it, and each page once', async () => {
      const { asSystem, file } = await withPage();
      await expect(asSystem(write(file)), 'nobody has asked').rejects.toMatchObject({
        code: '42501',
      });
      await asSystem(wish(`'asked'`));
      await asSystem(write(file));
      await asSystem(write(file, 2));
      await expect(asSystem(write(file))).rejects.toMatchObject({ code: '23505' });
      for (const wrong of [0, 2001])
        await expect(asSystem(write(file, wrong)), `${wrong}`).rejects.toThrow('has_a_page');
      await asSystem(wish(`'done'`));
      await expect(asSystem(write(file, 3)), 'it is read').rejects.toMatchObject({ code: '42501' });
    });

    it('stays as it was read, and goes as a whole or with its file', async () => {
      const { db, asSystem, file } = await withPage();
      const count = async () => (await db.admin.query('SELECT FROM archive_text')).rowCount;
      await asSystem(wish(`'asked'`));
      await asSystem(write(file));
      await expect(asSystem(`UPDATE archive_text SET body = 'Мили татко'`)).rejects.toMatchObject({
        code: '42501',
      });
      await asSystem(`DELETE FROM archive_text`);
      expect(await count()).toBe(0);
      await asSystem(write(file));
      await db.admin.query('DELETE FROM archive_file');
      expect(await count()).toBe(0);
    });

    it('is seen by nobody on the site, not even by its member', async () => {
      const { asMember, asSystem, file } = await withPage();
      await asSystem(wish(`'asked'`));
      await asSystem(write(file));
      for (const attempt of ['SELECT body FROM archive_text', write(file, 2), wish('NULL')])
        await expect(asMember(attempt), attempt).rejects.toMatchObject({ code: '42501' });
      expect((await asSystem('SELECT body FROM archive_text')).rowCount).toBe(1);
    });

    it('is wanted only of a picture that we have measured', async () => {
      const { db, plant } = await withFile('ready');
      const wanted = () => db.admin.query(wish(`'asked'`));
      await expect(wanted(), 'a recording').rejects.toThrow('is_read_when_ready');
      await db.admin.query('DELETE FROM archive_file');
      await plant('arrived');
      await expect(wanted(), 'not looked at').rejects.toThrow('is_read_when_ready');
    });
  });

  describe('with something that nobody else shall see', () => {
    /** One of our pictures, that has been measured. */
    async function withPicture(state: ItemState = 'draft') {
      const all = await withFile('ready', state);
      await all.db.admin.query('UPDATE archive_file SET width = 900, height = 600');
      const hide = (places: string, run = all.asMember, column = 'hidden') =>
        run(`UPDATE archive_file SET ${column} = '{${places}}'`);
      const places = async () =>
        (
          await all.db.admin.query<{ hidden: number[]; veiled: number[] }>(
            `SELECT hidden, veiled FROM archive_file WHERE id = $1`,
            [all.file],
          )
        ).rows[0];
      return { ...all, hide, places };
    }

    it('is told by the member or one of us, and only we tell what our copies hide', async () => {
      const { asSystem, hide, places } = await withPicture();
      expect(await places()).toEqual({ hidden: [], veiled: [] });

      expect((await hide('500,300,40')).rowCount).toBe(1);
      expect((await hide('1,2,30', asSystem, 'veiled')).rowCount).toBe(1);
      expect(await places()).toEqual({ hidden: [500, 300, 40], veiled: [1, 2, 30] });

      expect((await hide('500,300,40,1,2,30', asSystem)).rowCount).toBe(1);
      expect(await places()).toMatchObject({ hidden: [500, 300, 40, 1, 2, 30] });
      await expect(hide('1,2,30', undefined, 'veiled')).rejects.toMatchObject({ code: '42501' });
    });

    it('is told only of a draft of theirs, but we draw as long as there is a picture', async () => {
      const { asMember, hide } = await withPicture();
      const as = (sql: string) => asMember(sql, newMember().id);
      expect((await hide('1,2,30', as)).rowCount, 'another member').toBe(0);

      for (const state of ['uploaded', 'processing', 'in_review', 'published', 'hidden'] as const) {
        const later = await withPicture(state);
        expect((await later.hide('1,2,30')).rowCount, state).toBe(0);
        expect((await later.hide('1,2,30', later.asSystem, 'veiled')).rowCount, state).toBe(1);
      }
    });

    it('is only in a picture that we have measured, and in whole places', async () => {
      const { db, hide } = await withPicture();
      for (const wrong of ['1', '1,2', '1,2,3,4', '1,2,NULL'])
        await expect(hide(wrong), wrong).rejects.toThrow('archive_file_hides_places');

      await db.admin.query('UPDATE archive_file SET width = NULL, height = NULL');
      await expect(hide('1,2,30')).rejects.toThrow('archive_file_hides_in_pictures');
      expect((await hide('')).rowCount).toBe(1);
    });

    it('changes nothing else of a file that we have looked at', async () => {
      const { file, asMember, asSystem } = await withPicture();
      for (const [run, change] of [
        [asMember, 'arrived_at = now()'],
        [asMember, 'touched_at = now()'],
        [asSystem, `type = 'image/png', checked_at = now()`],
        [asSystem, 'width = 901'],
      ] as const)
        await expect(
          run(`UPDATE archive_file SET ${change} WHERE id = '${file}'`),
          change,
        ).rejects.toThrow('This does not change of a file that is ready.');
    });

    it('is told to whoever may see the picture, once others may look at it', async () => {
      const shown = async (state: ItemState, isOwn = true) => {
        const { db, file, member } = await withPicture(state);
        await db.admin.query(`UPDATE archive_file SET hidden = '{500,300,40}'`);
        const id = isOwn ? member.id : newMember().id;
        return (await db.withViewer({ kind: 'member', id }, (tx) => fileToShow(tx, file)))?.hidden;
      };
      for (const state of ['draft', 'uploaded', 'processing'] as const)
        expect(await shown(state), state).toEqual([]);
      for (const state of ['in_review', 'published', 'hidden'] as const)
        expect(await shown(state), state).toEqual([500, 300, 40]);

      expect(await shown('published', false)).toEqual([500, 300, 40]);
      expect(await shown('hidden', false)).toBeUndefined();
    });
  });

  describe('with something that nobody else shall hear', () => {
    /** One of our recordings, of ten minutes. */
    async function withSound(state: ItemState = 'draft') {
      const all = await withFile('ready', state);
      await all.db.admin.query(`UPDATE archive_file SET seconds = 600, wave = '\\x01'`);
      const mute = (moments: string, run = all.asMember, column = 'muted') =>
        run(`UPDATE archive_file SET ${column} = '{${moments}}'`);
      return { ...all, mute };
    }

    it('is told by the member or one of us, and only we tell where our copy is silent', async () => {
      const { asSystem, db, mute } = await withSound();

      expect((await mute('0,5,20,601')).rowCount).toBe(1);
      expect((await mute('20,30', asSystem, 'silenced')).rowCount).toBe(1);
      const { rows } = await db.admin.query('SELECT muted, silenced FROM archive_file');
      expect(rows).toEqual([{ muted: [0, 5, 20, 601], silenced: [20, 30] }]);

      expect((await mute('0,5,20,601,10,12', asSystem)).rowCount).toBe(1);
      await expect(mute('1,2', undefined, 'silenced')).rejects.toMatchObject({ code: '42501' });
    });

    it('is told only of a draft of theirs, but we mute as long as there is a copy', async () => {
      const { asMember, mute } = await withSound();
      const as = (sql: string) => asMember(sql, newMember().id);
      expect((await mute('1,2', as)).rowCount, 'another member').toBe(0);

      for (const state of ['uploaded', 'processing', 'in_review', 'published', 'hidden'] as const) {
        const later = await withSound(state);
        expect((await later.mute('1,2')).rowCount, state).toBe(0);
        expect((await later.mute('1,2', later.asSystem, 'silenced')).rowCount, state).toBe(1);
      }
    });

    it('is only in a recording that we have listened to, and in whole moments', async () => {
      const { db, mute } = await withSound();
      const many = Array.from({ length: 202 }, (_, second) => second).join();
      for (const wrong of ['1', '1,2,3', '1,NULL', '-1,2', '1,602', many])
        await expect(mute(wrong), wrong).rejects.toThrow('archive_file_mutes_moments');

      await db.admin.query('UPDATE archive_file SET seconds = NULL, wave = NULL');
      await expect(mute('1,2')).rejects.toThrow('archive_file_mutes_in_recordings');
      expect((await mute('')).rowCount).toBe(1);
    });

    it('is told to whoever may hear it, once others may listen', async () => {
      const told = async (state: ItemState, isOwn = true) => {
        const { db, file, member } = await withSound(state);
        await db.admin.query(`UPDATE archive_file SET muted = '{20,30}'`);
        const id = isOwn ? member.id : newMember().id;
        return (await db.withViewer({ kind: 'member', id }, (tx) => fileToShow(tx, file)))?.muted;
      };
      for (const state of ['draft', 'uploaded', 'processing'] as const)
        expect(await told(state), state).toEqual([]);
      for (const state of ['in_review', 'published', 'hidden'] as const)
        expect(await told(state), state).toEqual([20, 30]);

      expect(await told('published', false)).toEqual([20, 30]);
      expect(await told('hidden', false)).toBeUndefined();
    });
  });

  describe('with what is said in it', () => {
    async function withSound(state: ItemState = 'draft') {
      const all = await withFile('ready', state);
      await all.db.admin.query(`UPDATE archive_file SET seconds = 600, wave = '\\x01'`);
      const tell = (text: string, run = all.asMember) =>
        run(`UPDATE archive_file SET transcript = ${text}`);
      return { ...all, tell };
    }

    it('is written down by the member, in a draft of theirs', async () => {
      const { asMember, asSystem, db, tell } = await withSound();
      expect((await tell(`'0:07 Жънехме.'`)).rowCount).toBe(1);
      const { rows } = await asSystem('SELECT transcript FROM archive_file');
      expect(rows).toEqual([{ transcript: '0:07 Жънехме.' }]);
      expect((await tell('NULL')).rowCount).toBe(1);

      const another = await tell(`'Друго'`, (sql) => asMember(sql, newMember().id));
      expect(another.rowCount).toBe(0);
      for (const state of ['uploaded', 'processing', 'in_review', 'published', 'hidden'] as const)
        expect((await (await withSound(state)).tell(`'Друго'`)).rowCount, state).toBe(0);
      expect((await db.admin.query('SELECT transcript FROM archive_file')).rows).toEqual([
        { transcript: null },
      ]);
    });

    it('is only in a recording that we have listened to, and not too long', async () => {
      const { db, tell } = await withSound();
      expect((await tell(`repeat('а', 700000)`)).rowCount).toBe(1);
      for (const wrong of [`''`, `repeat('а', 700001)`])
        await expect(tell(wrong), wrong).rejects.toThrow('archive_file_says_what_is_heard');

      await tell('NULL');
      await db.admin.query('UPDATE archive_file SET seconds = NULL, wave = NULL');
      await expect(tell(`'0:07 Жънехме.'`)).rejects.toThrow('archive_file_says_what_is_heard');
    });

    it('can come from a program, which says how far it has got', async () => {
      const { asMember, asSystem, db } = await withSound();
      const heard = (until: string) => `UPDATE archive_file SET heard_until = ${until}`;
      const write = `UPDATE archive_file SET transcript = '0:07 Жънехме.', heard_until = 300`;
      for (const run of [asMember, asSystem]) expect((await run(write)).rowCount).toBe(1);
      for (const until of ['0', '600', 'NULL'])
        expect((await asMember(heard(until))).rowCount, until).toBe(1);

      for (const wrong of ['-1', '601'])
        await expect(asSystem(heard(wrong)), wrong).rejects.toThrow('is_heard_to_its_end');
      await db.admin.query(
        'UPDATE archive_file SET seconds = NULL, wave = NULL, transcript = NULL',
      );
      await expect(asSystem(heard('0'))).rejects.toThrow('archive_file_is_heard_to_its_end');
    });

    it('goes to its pages through us, and only of a recording', async () => {
      const { asMember, asSystem, db, file } = await withSound('uploaded');
      const write = (page: number) =>
        `INSERT INTO archive_text (file_id, page, body, hides_number) VALUES ('${file}', ${page}, 'Жънехме', false)`;
      expect((await asSystem(write(1))).rowCount).toBe(1);
      await expect(asMember(write(2))).rejects.toMatchObject({ code: '42501' });

      await db.admin.query('UPDATE archive_file SET seconds = NULL, wave = NULL');
      await expect(asSystem(write(2))).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('has a sum of its own once it is ready, and only of the right length', async () => {
    const { asSystem, plant } = await withFile('ready');
    const write = async (state: FileState, sum: string) =>
      asSystem(
        `UPDATE archive_file SET state = '${state}', checked_at = now(), checksum = ${sum},
           fault = ${state === 'refused' ? "'broken'" : 'NULL'} WHERE id = '${await plant('arrived')}'`,
      );
    expect((await write('ready', `sha256('a')`)).rowCount).toBe(1);
    for (const [state, sum] of [
      ['ready', `'\\x00'`],
      ['refused', `sha256('a')`],
    ] as const)
      await expect(write(state, sum)).rejects.toThrow('checksum_is_whole');
  });

  it('is missed by the worker when it goes, whoever takes it out', async () => {
    const { db, member, file, asMember, asSystem, plant } = await withFile('ready');
    const missed = async () => {
      const { rows } = await db.admin.query<{ aggregate_id: string; member_id: string | null }>(
        `SELECT aggregate_id, member_id FROM outbox WHERE name = 'archive_file.gone' ORDER BY position`,
      );
      expect(rows.every((row) => row.member_id === null)).toBe(true);
      return rows.map((row) => row.aggregate_id);
    };
    // Of one that never arrived there is nothing to take away.
    const [waiting, arrived, refused] = [
      ...[await plant('awaited'), await plant('arrived'), await plant('refused')],
    ];
    await asMember(`DELETE FROM archive_file WHERE id = '${waiting}'`);
    expect(await missed()).toEqual([]);

    await asMember(`DELETE FROM archive_file WHERE id = '${file}'`);
    await asSystem(`DELETE FROM archive_file WHERE id = '${refused}'`);
    expect(await missed()).toEqual([file, refused]);

    await db.withSystem('A member leaves', (tx) =>
      tx.member.deleteMany({ where: { id: member.id } }),
    );
    expect(await missed()).toEqual([file, refused, arrived]);
  });

  it('is found once more only where everybody can see it', async () => {
    const { db, member, asMember, plant } = await withFile('ready', 'published');
    const print = async (id: string) =>
      (
        await db.admin.query<{ print: string }>(
          `SELECT encode(fingerprint, 'hex') AS print FROM archive_file WHERE id = $1`,
          [id],
        )
      ).rows[0]?.print;
    /** Whether somebody else is told of an item with a file in these states. */
    const isTold = async (file: FileState, item: ItemState) => {
      const its = await itemOf(db, member, item);
      const found = await asMember(
        `SELECT published_item_with('\\x${(await print(await plant(file, its))) ?? ''}') AS item`,
        newMember().id,
      );
      expect([[{ item: its }], [{ item: null }]]).toContainEqual(found.rows);
      return found.rows.some((row: { item: string | null }) => row.item === its);
    };

    for (const item of ITEM_STATES) {
      expect(await isTold('ready', item), item).toBe(item === 'published');
    }
    for (const file of FILE_STATES) {
      expect(await isTold(file, 'published'), file).toBe(file === 'ready');
    }
  });

  it('names the item that everybody can see with the very same file', async () => {
    const { db, id, member, plant } = await withFile('ready', 'published');
    const fingerprints = await db.admin.query<{ fingerprint: Buffer }>(
      'SELECT fingerprint FROM archive_file WHERE item_id = $1',
      [id],
    );
    const [{ fingerprint } = expect.fail()] = fingerprints.rows;
    const lookFor = (print: Buffer) => [
      db.withViewer(newMember(), (tx) => publishedItemWith(tx, print)),
      db.withSystem('Test', (tx) => publishedItemWith(tx, print)),
    ];
    expect(await Promise.all(lookFor(fingerprint))).toEqual([id, id]);

    await plant('ready', await itemOf(db, member, 'published'));
    expect(await Promise.all(lookFor(Buffer.alloc(32)))).toEqual([undefined, undefined]);
  });

  it('goes with its item and its member', async () => {
    const { db, id, file, member, plant, stateOf } = await withFile();
    const second = await plant('ready', await itemOf(db, member, 'published'));

    await db.admin.query(`DELETE FROM archive_item WHERE id = $1`, [id]);
    expect([await stateOf(file), await stateOf(second)]).toEqual([undefined, 'ready']);

    await db.admin.query(`DELETE FROM member WHERE id = $1`, [member.id]);
    expect(await stateOf(second)).toBeUndefined();
  });
});

describe('a recording of the old site', () => {
  /** What the import writes of a film. */
  const filmIn = (item: string, member: string, { state = 'arrived', brought = 'now()' } = {}) =>
    `INSERT INTO archive_file (${FILE_COLUMNS}, state, begun_at, touched_at, arrived_at, brought_at)
     VALUES (gen_random_uuid(), '${item}', '${member}', 1, 'video/mp4', 1000, sha256(uuid_send('${item}')),
       '${state}', now(), now(), ${state === 'arrived' ? 'now()' : 'NULL'}, ${brought})`;

  it('is brought by us, as a draft and with a file that somebody still has to look at', async () => {
    const { db, member } = await world();
    const bring = (sql: string) => db.as('rodnapamet_system', member.id, sql);
    const draft = (state: string) =>
      bring(
        `INSERT INTO archive_item (id, member_id, kind, state, title, interview, begun_at, changed_at)
         VALUES ('${randomUUID()}', '${member.id}', 'audio', '${state}', 'Разговор', 'values', now(), now())
         RETURNING id`,
      );
    const { id } = (await draft('draft')).rows[0] as { id: string };
    await expect(draft('published')).rejects.toMatchObject({ code: '42501' });

    for (const wrong of [{ state: 'awaited' }, { brought: 'NULL' }])
      await expect(bring(filmIn(id, member.id, wrong))).rejects.toThrow();
    await bring(filmIn(id, member.id));
  });

  it('does not count against what a member can keep, and no member can say that it is one', async () => {
    const { db, id, member, asMember } = await world();
    await db.admin.query(filmIn(id, member.id));
    expect(await db.withViewer(member, (tx) => holdStorage(tx, member.id))).toBe(0);

    await expect(asMember(filmIn(id, member.id, { state: 'awaited' }))).rejects.toMatchObject({
      code: '42501',
    });
    await expect(
      asMember(
        `INSERT INTO archive_file (${FILE_COLUMNS}, state, begun_at, touched_at)
         VALUES ('${randomUUID()}', '${id}', '${member.id}', 1, 'video/mp4', 1000,
           decode(repeat('a', 64), 'hex'), 'awaited', now(), now())`,
      ),
    ).rejects.toMatchObject({ code: '23514', constraint: 'archive_file_type_is_one' });
    await expect(
      asMember(`UPDATE archive_file SET brought_at = NULL WHERE item_id = '${id}'`),
    ).rejects.toMatchObject({ code: '42501' });
  });
});

describe('the storage of a member', () => {
  it('is counted without what we have refused, and one after the other', async () => {
    const { db, id, member, asMember } = await world();
    for (const digit of ['1', '2', '3']) {
      await asMember(
        `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state,
           begun_at, touched_at)
         VALUES ('${randomUUID()}', '${id}', '${member.id}', 1, 'application/pdf', 524288000,
           decode(repeat('${digit}', 64), 'hex'), 'awaited', now(), now())`,
      );
    }
    const other = newMember();
    const both = await Promise.all([
      db.withViewer(member, (tx) => holdStorage(tx, member.id)),
      db.withViewer(other, (tx) => holdStorage(tx, other.id)),
    ]);
    expect(both).toEqual([3 * 524_288_000, 0]);

    await db.admin.query(
      `UPDATE archive_file SET state = 'refused', fault = 'film', arrived_at = now(), checked_at = now()
       WHERE fingerprint = decode(repeat('1', 64), 'hex')`,
    );
    const holder = Promise.withResolvers<undefined>();
    const holds = Promise.withResolvers<undefined>();
    const steps: string[] = [];
    const first = db.withViewer(member, async (tx) => {
      await holdStorage(tx, member.id);
      holds.resolve(undefined);
      await holder.promise;
      steps.push('first');
    });
    await holds.promise;
    const second = db.withViewer(member, async (tx) => {
      const bytes = await holdStorage(tx, member.id);
      steps.push('second');
      return bytes;
    });
    await vi.waitFor(async () => {
      const { rowCount } = await db.admin.query(
        `SELECT FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`,
      );
      expect(rowCount).toBeGreaterThan(0);
    });
    holder.resolve(undefined);

    await first;
    expect(await second).toBe(2 * 524_288_000);
    expect(steps).toEqual(['first', 'second']);
  });
});
