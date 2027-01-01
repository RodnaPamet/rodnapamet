import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const SAID = '2027-01-01T10:00:00.000Z';
const DUE = '2027-01-15T10:00:00.000Z';
const BEGUN = '2026-12-31T08:00:00.000Z';

interface Told {
  readonly declared?: 'living' | 'deceased' | 'unknown';
  readonly purpose?: string;
  readonly way?: 'spoken' | 'signed' | 'tap';
  readonly isHeard?: boolean;
  readonly about?: string;
  readonly relation?: 'self' | 'grandparent';
}

/** A recording with its file, as the contributor has sent it. */
async function recordingOf(db: TestDatabase, member: Member, kind = 'audio', type = 'audio/mp4') {
  const [item, file] = [randomUUID(), randomUUID()];
  await db.admin.query(
    `INSERT INTO archive_item (id, member_id, kind, state, title, holder, rights, shows_living, language,
       interview, begun_at, changed_at, sent_at)
     VALUES ($1, $2, $3, 'in_review', 'Разказва баба Гана', 'contributor', 'own_work', true, 'bg',
       $5, $4, $4, $4)`,
    [item, member.id, kind, BEGUN, kind === 'audio' ? 'talk' : null],
  );
  await db.admin.query(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, begun_at,
       touched_at, arrived_at, checked_at, checksum)
     VALUES ($1, $2, $3, 1, $5, 4000000, sha256('a file'), 'ready', $4, $4, $4, $4, sha256('a file'))`,
    [file, item, member.id, BEGUN, type],
  );
  return { item, file };
}

async function world() {
  const db = await testDatabase();
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  await plantSettlements(db, '1');
  const { item, file } = await recordingOf(db, member);
  const run = (sql: string, ...values: unknown[]) => db.admin.query(sql, values);
  const asMember = (sql: string, who = member.id) => db.as('rodnapamet_app', who, sql);
  const asSystem = (sql: string) => db.as('rodnapamet_system', undefined, sql);

  const mention = async (declared = 'living', role = 'speaks', of = item) => {
    const id = randomUUID();
    await run(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by)
       VALUES ($1, $2, $3, $4, 'баба Гана', $5, $3)`,
      ...[id, of, member.id, role, declared],
    );
    return id;
  };
  const speaker = async (id: string, relation: Told['relation'] = 'grandparent') =>
    run(
      `INSERT INTO speaker (id, item_id, member_id, position, age, relation, shown_as)
       VALUES ($1, $2, $3, 1, 78, $4, 'initials')`,
      ...[id, item, member.id, relation],
    );
  /** Somebody who speaks in it and has agreed, as in "told". */
  const agrees = async (told: Told = {}) => {
    const { declared, purpose, way, isHeard = true, about = item, relation } = told;
    const [id, consent, slip] = [await mention(declared), randomUUID(), randomUUID()];
    await speaker(id, relation);
    await run(
      'INSERT INTO consent_slip (id, created_at, code_hash, language) VALUES ($1, $2, sha256($3), $4)',
      ...[slip, SAID, Buffer.from(slip), 'bg'],
    );
    await run(
      `INSERT INTO consent (id, slip_id, member_id, purpose, thing_id, text_version, language, way, given_at, taken_by)
       VALUES ($1, $2, $3, $4, $5, 2, 'bg', $6, $7, $8)`,
      ...(way === 'tap' ? [consent, null, member.id] : [consent, slip, null]),
      ...[purpose ?? 'recording', about, way ?? 'spoken', SAID, way === 'tap' ? null : member.id],
    );
    await run('UPDATE speaker SET consent_id = $2 WHERE id = $1', id, consent);
    if (isHeard)
      await run(
        'UPDATE speaker SET heard_in = $2, heard_from = 3, heard_to = 21 WHERE id = $1',
        ...[id, file],
      );
    return { id, consent };
  };
  const publish = (at = DUE, id = item) =>
    asSystem(
      `UPDATE archive_item SET state = 'published', changed_at = '${at}', published_at = '${at}'
       WHERE id = '${id}'`,
    );
  const draft = () => run(`UPDATE archive_item SET state = 'draft'`);
  const all = { run, asMember, asSystem, mention, speaker, agrees, publish, draft };
  return { db, member, item, file, ...all };
}

const NOT_YET = 'Not everybody in this recording has agreed fourteen days ago';

describe('a recording', () => {
  it('is published fourteen days after everybody in it has agreed, and not a moment earlier', async () => {
    const { agrees, publish } = await world();
    await agrees();
    await agrees();
    await expect(publish('2027-01-15T09:59:59.999Z')).rejects.toThrow(NOT_YET);
    expect((await publish()).rowCount).toBe(1);
  });

  it('is not published before somebody says who speaks', async () => {
    const { mention, publish, agrees } = await world();
    await mention('living', 'made');
    await expect(publish()).rejects.toThrow('Nobody says who speaks in this recording');
    await agrees();
    await mention();
    await expect(publish()).rejects.toThrow(NOT_YET);
  });

  it.each<[string, Told]>([
    ['is about another recording', { about: randomUUID() }],
    ['is about a photograph', { purpose: 'photo' }],
    ['is only about a name', { purpose: 'named' }],
    ['can be heard nowhere', { isHeard: false }],
    ['comes from the family of somebody who lives', { purpose: 'remembered' }],
    ['comes from the family before we know', { purpose: 'remembered', declared: 'unknown' }],
    ['is the word of the contributor for somebody else', { way: 'tap' }],
    ['a contributor has heard from themselves', { relation: 'self' }],
  ])('is not published with a consent that %s', async (_, told) => {
    const { agrees, publish } = await world();
    await agrees();
    await agrees(told);
    await expect(publish()).rejects.toThrow(NOT_YET);
  });

  it.each<[string, Told]>([
    ['has a signature', { way: 'signed', isHeard: false }],
    [
      'is the word of the contributor for themselves',
      { way: 'tap', relation: 'self', isHeard: false },
    ],
    ['comes from the family', { purpose: 'remembered', declared: 'deceased', isHeard: false }],
    ['somebody has given before they died', { declared: 'deceased' }],
  ])('is published with a consent that %s', async (_, told) => {
    const { agrees, publish } = await world();
    await agrees(told);
    expect((await publish()).rowCount).toBe(1);
  });

  it('comes back only while everybody still agrees', async () => {
    const { agrees, publish, asSystem, run } = await world();
    const { consent } = await agrees();
    await publish();
    await asSystem(`UPDATE archive_item SET state = 'hidden'`);
    expect((await publish()).rowCount).toBe(1);

    await asSystem(`UPDATE archive_item SET state = 'hidden'`);
    await run(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way) VALUES ($1, $2, 'code')`,
      ...[consent, DUE],
    );
    await expect(publish('2027-02-15T10:00:00.000Z')).rejects.toThrow(NOT_YET);
  });

  it('needs a new consent once there is more to hear, or less', async () => {
    const { agrees, publish, run, file } = await world();
    const { id } = await agrees();
    await run('UPDATE archive_file SET begun_at = $1', '2027-01-01T10:00:00.001Z');
    await expect(publish()).rejects.toThrow(NOT_YET);
    await run('UPDATE archive_file SET begun_at = $1', SAID);

    await run('DELETE FROM archive_file WHERE id = $1', file);
    const { rows } = await run('SELECT heard_in, heard_from FROM speaker WHERE id = $1', id);
    expect(rows).toEqual([{ heard_in: null, heard_from: 3 }]);
    await expect(publish()).rejects.toThrow(NOT_YET);
  });

  it('is a recording under every name', async () => {
    const { db, member, publish } = await world();
    const hidden = await recordingOf(db, member, 'photo', 'audio/mp4');
    await expect(publish(DUE, hidden.item)).rejects.toThrow('Nobody says who speaks');
    const photo = await recordingOf(db, member, 'photo', 'image/jpeg');
    expect((await publish(DUE, photo.item)).rowCount).toBe(1);
  });
});

describe('the speakers of a recording', () => {
  const adds = ({ item, member }: { item: string; member: Member }, id: string, who = member.id) =>
    `INSERT INTO speaker (id, item_id, member_id, position, relation, shown_as)
     VALUES ('${id}', '${item}', '${who}', 1, 'kin', 'age')`;

  it('are told by the contributor, in a draft, once they are named', async () => {
    const here = await world();
    const { asMember, mention, draft, db, member } = here;
    const [speaks, author] = [await mention(), await mention('living', 'made')];
    await expect(asMember(adds(here, speaks))).rejects.toThrow('row-level security');
    await draft();
    await expect(asMember(adds(here, author))).rejects.toThrow('row-level security');
    const other = await recordingOf(db, member);
    await draft();
    await expect(asMember(adds({ ...here, item: other.item }, speaks))).rejects.toThrow(
      'row-level security',
    );
    await asMember(adds(here, speaks));
    expect((await asMember(`UPDATE speaker SET age = 80, home = '1'`)).rowCount).toBe(1);
  });

  it('are seen and changed by nobody else', async () => {
    const { db, agrees, asMember, draft, member, item } = await world();
    const { id } = await agrees();
    await draft();
    const other = newMember();
    await PLANTERS['member']?.(db, other);
    for (const sql of [
      'SELECT id FROM speaker',
      'UPDATE speaker SET age = 1',
      'DELETE FROM speaker',
    ])
      expect((await asMember(sql, other.id)).rowCount, sql).toBe(0);
    await expect(asMember(adds({ item, member }, id, other.id), other.id)).rejects.toThrow(
      'row-level security',
    );
    expect((await asMember('SELECT id FROM speaker')).rows).toEqual([{ id }]);
  });

  it('agree only through our program', async () => {
    const { agrees, asMember, asSystem, draft, run } = await world();
    const { id } = await agrees();
    await draft();
    const made = randomUUID();
    for (const what of ['consent_id', 'named_id', 'heard_in'])
      await expect(asMember(`UPDATE speaker SET ${what} = '${made}'`), what).rejects.toThrow(
        'permission denied',
      );
    await asSystem(`UPDATE speaker SET named_id = '${made}' WHERE id = '${id}'`);
    const { rows } = await run('SELECT named_id FROM speaker');
    expect(rows).toEqual([{ named_id: made }]);
  });

  it('stay as they are once the recording has been sent', async () => {
    const { agrees, asMember } = await world();
    await agrees();
    for (const sql of ['UPDATE speaker SET age = 1', 'DELETE FROM speaker'])
      expect((await asMember(sql)).rowCount, sql).toBe(0);
  });

  it('keep their consent when the contributor corrects a name, but nobody has confirmed it any more', async () => {
    const { agrees, asMember, draft, run } = await world();
    const { id, consent } = await agrees({ declared: 'deceased' });
    await draft();
    const facts = async () => {
      const { rows } = await run(
        `SELECT name, confirmed_by, consent_id FROM person_mention JOIN speaker USING (id)
         WHERE id = $1`,
        id,
      );
      return rows as unknown[];
    };
    const confirmed = randomUUID();
    const before = { confirmed_by: confirmed, consent_id: consent };
    await run('UPDATE person_mention SET confirmed_by = $1', confirmed);
    await asMember(`UPDATE person_mention SET second = 4, name = name`);
    expect(await facts()).toEqual([{ ...before, name: 'баба Гана' }]);

    await asMember(`UPDATE person_mention SET name = 'баба Гана Петрова'`);
    expect(await facts()).toEqual([{ ...before, name: 'баба Гана Петрова', confirmed_by: null }]);
  });

  it('go with their name', async () => {
    const { agrees, asMember, draft, run } = await world();
    await agrees();
    await draft();
    await asMember('DELETE FROM person_mention');
    expect((await run('SELECT FROM speaker')).rowCount).toBe(0);
  });

  it.each([
    ['speaker_has_an_age', 'age = -1'],
    ['speaker_has_an_age', 'age = 131'],
    ['speaker_has_a_place', 'position = 0'],
    ['speaker_is_heard_somewhere', 'heard_to = NULL'],
    ['speaker_is_heard_somewhere', 'heard_from = NULL, heard_in = NULL'],
    ['speaker_is_heard_somewhere', 'heard_from = 21'],
    ['speaker_is_heard_somewhere', 'heard_from = -1'],
    ['speaker_agrees_where_heard', 'consent_id = NULL'],
    ['speaker_agrees_where_heard', 'heard_from = NULL, heard_to = NULL'],
    ['speaker_agrees_before_named', 'named_id = id, heard_in = NULL, consent_id = NULL'],
  ])('obey %s: %s', async (constraint, what) => {
    const { agrees, run } = await world();
    await agrees();
    await expect(run(`UPDATE speaker SET ${what}`)).rejects.toThrow(constraint);
  });
});

describe('the chapters of a recording', () => {
  const begins = (
    { item, file, member }: { item: string; file: string; member: Member },
    { second = 0, question = 'NULL', title = `'За чешмата'` } = {},
  ) =>
    `INSERT INTO recording_chapter (file_id, second, item_id, member_id, question, title)
     VALUES ('${file}', ${String(second)}, '${item}', '${member.id}', ${question}, ${title})`;

  it('are written and taken out by the contributor, in a draft', async () => {
    const here = await world();
    const { asMember, draft, db, member } = here;
    await expect(asMember(begins(here))).rejects.toThrow('row-level security');
    const other = await recordingOf(db, member);
    await draft();
    await expect(asMember(begins({ ...here, file: other.file }))).rejects.toThrow(
      'row-level security',
    );
    await asMember(begins(here));
    const stranger = newMember();
    await PLANTERS['member']?.(db, stranger);
    for (const sql of ['SELECT second FROM recording_chapter', 'DELETE FROM recording_chapter'])
      expect((await asMember(sql, stranger.id)).rowCount, sql).toBe(0);
    await expect(asMember(begins(here), stranger.id)).rejects.toThrow('row-level security');
    expect((await asMember('DELETE FROM recording_chapter')).rowCount).toBe(1);
  });

  it('go with their file', async () => {
    const here = await world();
    await here.run(begins(here));
    await here.run('DELETE FROM archive_file');
    expect((await here.run('SELECT FROM recording_chapter')).rowCount).toBe(0);
  });

  it.each([
    ['has_begun', { second: -1 }],
    ['is_about_something', { title: 'NULL' }],
    ['question_exists', { question: '0' }],
    ['question_exists', { question: '14' }],
    ['title_fits', { title: `''` }],
    ['title_fits', { title: `repeat('а', 151)` }],
  ])('obey recording_chapter_%s: %s', async (constraint, about) => {
    const here = await world();
    await here.run(begins(here, { second: 1, question: '1', title: 'NULL' }));
    await expect(here.run(begins(here, about))).rejects.toThrow(`recording_chapter_${constraint}`);
  });
});

describe('what kind of interview it is', () => {
  it('is known only of a recording, and the kind of story only of a story', async () => {
    const { db, member, run } = await world();
    const { item } = await recordingOf(db, member, 'photo', 'image/jpeg');
    const set = (what: string, kind: string) =>
      run(`UPDATE archive_item SET ${what} WHERE kind = '${kind}'`);
    await expect(set(`interview = 'talk'`, 'photo')).rejects.toThrow(
      'archive_item_is_an_interview',
    );
    await expect(set(`story = 'song'`, 'audio')).rejects.toThrow('archive_item_is_an_interview');
    await expect(set(`interview = NULL, story = 'song'`, 'audio')).rejects.toThrow(
      'archive_item_is_an_interview',
    );
    await set(`interview = 'story', story = 'song'`, 'audio');
    await run('DELETE FROM archive_item WHERE id = $1', item);
  });

  it('is forgotten with everything else once the item is removed', async () => {
    const { asSystem, run } = await world();
    await run(`UPDATE archive_item SET interview = 'story', story = 'song'`);
    await asSystem(`UPDATE archive_item SET state = 'removed'`);
    await run(`UPDATE archive_item SET interview = 'talk'`);
    const { rows } = await run('SELECT interview, story FROM archive_item');
    expect(rows).toEqual([{ interview: null, story: null }]);
  });
});
