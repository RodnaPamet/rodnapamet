import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addGiver } from '../../src/consent/index.ts';
import { HOUR } from '../accounts/tools.ts';
import { BELITSA, DONKA, granny } from '../archive/tools.ts';
import { FACES, reviews, reviewsOfTalks } from './tools.ts';

const CONFLICT = { code: 'conflict' };
const MISSING = { code: 'not_found' };

/** The first file of an item. */
async function world() {
  const all = await reviews();
  const { database, waiting, take, iva } = all;
  const run = (sql: string, values: unknown[]) => database.admin.query(sql, values);
  const fileOf = async (item: string) => {
    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT id FROM archive_file WHERE item_id = $1',
      [item],
    );
    return rows[0]?.id ?? '';
  };
  /** An item that Iva reviews, and its file. */
  const taken = async (changes: Parameters<typeof waiting>[0] = {}) => {
    const item = await waiting(changes);
    const until = await take(iva, item);
    return { item, file: await fileOf(item), until };
  };
  return { ...all, run, fileOf, taken };
}

describe('whoever reviews an item', () => {
  it('reads all of it, also the names of people of today', async () => {
    const { taken, open, iva, ana, boyan, clock } = await world();
    const neighbour = {
      ...DONKA,
      name: 'Иван Образцов',
      declared: 'living',
      bornIn: 1950,
    } as const;
    const { item, file, until } = await taken({
      mentions: [
        { ...neighbour, diedIn: null },
        { ...DONKA, position: null },
      ],
      ...{
        showsLiving: true,
        dated: 'около 1985 г.',
        date: { edtf: '1985~', calendar: null },
      },
      ...{ source: 'Албумът на баба', rights: 'own_work' },
    });
    const opened = await open(iva, item);
    expect(opened).toMatchObject({
      ...{ until, sentAt: clock.now(), notBefore: null, member: boyan.id, given: null },
      ...{ hiddenAt: null, takedown: null },
      reasons: ['new_contributor', 'living'],
      checks: ['words', 'pictures', 'living'],
      facts: { title: 'Жътва край реката', source: 'Албумът на баба', showsLiving: true },
      places: [{ id: BELITSA, name: 'Белица' }],
      ...{ interview: null, consents: [], numbers: [], decisions: [] },
    });
    expect(JSON.stringify(opened.mentions)).toContain('Иван Образцов');
    expect(JSON.stringify(opened.mentions)).toContain('Донка Примерова');
    expect(opened.files).toMatchObject([
      { id: file, hidden: [{ x: FACES[0], y: FACES[1], radius: FACES[2] }] },
    ]);
    expect(opened.files[0]?.views).toContain('medium');
    expect(opened.files[0]?.views).not.toContain('original');
    await expect(open(ana, item)).rejects.toMatchObject(CONFLICT);
    await expect(open(boyan, item)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('sees whether the person whom it was brought for still agrees', async () => {
    const { taken, open, member, tools, run, iva } = await world();
    const giver = randomUUID();
    const given = { id: giver, way: 'spoken', textVersion: 1, language: 'bg' } as const;
    await addGiver(member, given, tools);
    const { item } = await taken({ giver });
    expect((await open(iva, item)).given).toEqual({ isAgreed: true });
    await run(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way) VALUES ($1, now(), 'code')`,
      [giver],
    );
    expect((await open(iva, item)).given).toEqual({ isAgreed: false });
  });

  it('is told on which pages a program has seen a personal number, and reads each page', async () => {
    const { taken, open, read, run, iva, ana, waiting, fileOf } = await world();
    const { item, file } = await taken();
    await run(
      `INSERT INTO archive_text (file_id, page, body, hides_number)
       VALUES ($1, 1, 'Родена на …', true), ($1, 2, 'Пѣсень', false), ($1, 3, 'Син на …', true)`,
      [file],
    );
    expect((await open(iva, item)).numbers).toEqual([
      { file, page: 1 },
      { file, page: 3 },
    ]);
    expect(await read(iva, item, file, 1)).toEqual({ text: 'Родена на …', isChecked: false });
    expect(await read(iva, item, file, 4)).toEqual({ text: null, isChecked: false });
    await expect(read(ana, item, file, 1)).rejects.toMatchObject(CONFLICT);
    await expect(read(iva, item, await fileOf(await waiting()), 1)).rejects.toMatchObject(MISSING);
  });

  it('sees its pictures as everybody will see them', async () => {
    const { taken, look, run, iva, ana, clock, waiting, fileOf } = await world();
    const { item, file } = await taken({ showsLiving: true });
    const address = await look(iva, item, file, 'medium');
    expect(address).toMatch(new RegExp(String.raw`/copies/${file}/[0-9a-f]{64}/medium`, 'u'));
    await expect(look(iva, item, file, 'sound')).rejects.toMatchObject(MISSING);
    await expect(look(iva, item, file, 'whole')).rejects.toMatchObject(MISSING);
    await expect(look(iva, item, file, 'medium', 2)).rejects.toMatchObject(MISSING);
    await expect(look(iva, item, randomUUID(), 'medium')).rejects.toMatchObject(MISSING);
    await expect(look(iva, item, await fileOf(await waiting()), 'medium')).rejects.toMatchObject(
      MISSING,
    );
    await expect(look(ana, item, file, 'medium')).rejects.toMatchObject(CONFLICT);

    await run('UPDATE archive_file SET pages = 2, hidden = $2, veiled = $2 WHERE id = $1', [
      file,
      [],
    ]);
    await run(
      'INSERT INTO archive_page (file_id, number, width, height) VALUES ($1, 2, 600, 900)',
      [file],
    );
    expect(await look(iva, item, file, 'medium', 2)).toContain(`/copies/${file}/pages/2/medium`);
    await expect(look(iva, item, file, 'medium', 3)).rejects.toMatchObject(MISSING);
    clock.advance(24 * HOUR);
    await expect(look(iva, item, file, 'medium')).rejects.toMatchObject(CONFLICT);
  });
});

describe('whoever reviews a recording', () => {
  it('can hear all of it, also what everybody will not', async () => {
    const { shelf, staff, send, take, open, look, iva, clock } = await reviewsOfTalks();
    const { item, file } = shelf;
    const speaker = granny();
    await shelf.tell({ speakers: [speaker], muted: [{ file, moments: [{ from: 2, to: 40 }] }] });
    await staff.database.admin.query('UPDATE archive_file SET silenced = muted WHERE id = $1', [
      file,
    ]);
    await shelf.agree(speaker.id);
    await send(item);
    await take(iva, item);

    const opened = await open(iva, item);
    expect(opened).toMatchObject({
      notBefore: new Date(clock.now().getTime() + 14 * 24 * HOUR),
      checks: expect.arrayContaining(['words', 'sound', 'consent']) as unknown,
      files: [{ id: file, seconds: 600, muted: [{ from: 2, to: 40 }] }],
    });
    expect(JSON.stringify(opened.interview)).toContain('Донка Примерова');
    expect(await look(iva, item, file, 'whole')).toContain(`/copies/${file}/sound`);
    expect(await look(iva, item, file, 'sound')).toMatch(
      new RegExp(String.raw`/copies/${file}/[0-9a-f]{64}/sound`, 'u'),
    );
  });
});
