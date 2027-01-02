import { randomUUID } from 'node:crypto';
import { requestNumber } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { removeGone } from '../../src/archive/index.ts';
import { forgetAgain, noteRemoved } from '../../src/gone.ts';
import { sealItem } from '../../src/reviews/index.ts';
import { handOverSeal } from '../../src/reviews/letters.ts';
import { memoryFiles, memoryPost } from '../../src/testing/index.ts';
import { BELITSA, DONKA } from '../archive/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { reviews } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const SAW = 'На снимката има дете, на което някой прави зло.';
const TEAM = 'team@example.org';

/** Something that Boyan has sent, and Iva who has seen it. */
async function seen() {
  const all = await reviews();
  const { database, clock, iva } = all;
  const item = await all.waiting({ mentions: [DONKA] });
  const files = memoryFiles();
  const post = memoryPost();
  const rows = async (sql: string) => (await database.admin.query(sql)).rows as unknown[];
  const [file] = (await database.admin.query<{ id: string }>('SELECT id FROM archive_file')).rows;
  return {
    ...{ ...all, item, files, post, rows, file: file?.id ?? '' },
    gone: { database, files, clock },
    desk: { database, post, clock, teamMailbox: TEAM },
    seal: async (who = iva) => sealItem(await who.now(), { item, explanation: SAW }, all.tools),
  };
}

describe('sealing an item', () => {
  it.each(['waits', 'is published', 'is taken down'])('that %s takes it away', async (state) => {
    const { item, iva, seal, stateOf, acts, take, publish, takeDown, rows, list, hidden } =
      await seen();
    if (state !== 'waits') {
      await take(iva, item);
      await publish(iva, item);
    }
    if (state === 'is taken down') await takeDown(iva, item);
    await seal();
    expect(await stateOf(item)).toBe('removed');
    expect((await acts()).at(-1)).toEqual({ action: 'item_sealed', item, by: iva.id });
    expect(await rows('SELECT 1 FROM archive_file')).toEqual([]);
    expect(await rows('SELECT 1 FROM item_takedown WHERE ended_at IS NULL')).toEqual([]);
    for (const { items } of [await list(iva), await hidden(iva)]) expect(items).toEqual([]);
  });

  it('keeps everything that the police may ask for, for a year', async () => {
    const { item, iva, boyan, seal, database, file, clock } = await seen();
    await seal();
    const { rows } = await database.admin.query<{ kept: object }>(
      'SELECT *, keep_until::text AS until FROM item_seal',
    );
    expect(rows).toMatchObject([
      {
        ...{ item_id: item, member_id: boyan.id, sealed_by: iva.id, explanation: SAW },
        ...{ sealed_at: clock.now(), until: '2028-03-01', files: [file] },
        kept: {
          contributor: { id: boyan.id, email: 'boyan@example.org' },
          content: { facts: { title: 'Жътва край реката' }, mentions: [{ name: DONKA.name }] },
          files: [{ id: file, sha256: expect.stringMatching(/^[\da-f]{64}$/u) as string }],
        },
      },
    ]);
  });

  it('does not tell whoever brought it', async () => {
    const { seal, rows } = await seen();
    const before = await rows('SELECT id FROM account_notice ORDER BY id');
    await seal();
    expect(await rows('SELECT id FROM account_notice ORDER BY id')).toEqual(before);
  });

  it('is for whoever may review the item', async () => {
    const { ana, iva, boyan, staff, seal, item, stateOf } = await seen();
    await expect(seal(boyan)).rejects.toMatchObject(FORBIDDEN);
    await makeSteward(await ana.now(), (await iva.now()).member, BELITSA, staff.tools);
    await expect(seal(iva)).rejects.toMatchObject(FORBIDDEN);
    expect(await stateOf(item)).toBe('in_review');
    await seal(ana);
    await expect(seal(ana)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the files of something sealed', () => {
  it('lose every copy that somebody could see, and keep the original', async () => {
    const { seal, file, files, gone } = await seen();
    const picture = { bytes: Buffer.of(1), type: 'image/jpeg' };
    for (const key of [`originals/${file}`, `copies/${file}/small`]) await files.put(key, picture);
    await seal();
    await removeGone(file, gone);
    expect(await files.read(`copies/${file}/small`)).toBeUndefined();
    expect(await files.read(`originals/${file}`)).toBeDefined();
    await gone.database.withSystem('End a seal', (tx) => tx.itemSeal.deleteMany());
    await removeGone(file, gone);
    expect(await files.read(`originals/${file}`)).toBeUndefined();
  });
});

describe('after an older copy of the database', () => {
  /** As if the copy had been made before the item was removed. */
  const bringBack = (item: string) => [
    'ALTER TABLE archive_item DISABLE TRIGGER USER',
    `UPDATE archive_item SET state = 'hidden', title = 'Back', holder = 'contributor', rights = 'own_work',
       shows_living = false WHERE id = '${item}'`,
    'ALTER TABLE archive_item ENABLE TRIGGER USER',
  ];

  it.each([true, false])('what was removed goes again, sealed: %s', async (isSealed) => {
    const { item, seal, iva, ana, gone, database, rows, stateOf, takeDown, take, remove } =
      await seen();
    if (isSealed) await seal();
    else {
      await takeDown(iva, item);
      await take(ana, item);
      await remove(ana, item);
    }
    expect(
      await rows("SELECT aggregate_id FROM outbox WHERE name = 'archive_item.removed'"),
    ).toEqual([{ aggregate_id: item }]);
    await noteRemoved(item, gone);
    await noteRemoved(item, gone);
    await database.admin.query('DELETE FROM item_seal');
    for (const sql of bringBack(item)) await database.admin.query(sql);

    expect(await forgetAgain(gone)).toEqual({ items: 1, consents: 0, members: 0 });
    expect(await stateOf(item)).toBe('removed');
    expect(await rows('SELECT sealed_by FROM item_seal')).toEqual(
      isSealed ? [{ sealed_by: iva.id }] : [],
    );
    expect(await forgetAgain(gone)).toEqual({ items: 0, consents: 0, members: 0 });
  });
});

describe('the letter about a seal', () => {
  it('tells our mailbox once, and not what was seen', async () => {
    const { seal, item, desk, post } = await seen();
    await seal();
    await handOverSeal(item, desk);
    await handOverSeal(item, desk);
    await handOverSeal(randomUUID(), desk);
    const [letter, ...others] = post.letters;
    expect(others).toEqual([]);
    expect(letter).toMatchObject({
      ...{ id: `${item}.seal`, to: TEAM },
      subject: bg.seal.subject.replace('{number}', requestNumber(item)),
    });
    expect(letter?.text).toContain(item);
    expect(letter?.text).toContain('1 март 2028 г.');
    for (const secret of [SAW, 'boyan@', 'Жътва', '{']) expect(letter?.text).not.toContain(secret);
  });

  it('is tried again when there is no such mailbox', async () => {
    const { seal, item, desk } = await seen();
    await seal();
    const broken = handOverSeal(item, { ...desk, post: memoryPost([TEAM]) });
    await expect(broken).rejects.toThrow('The mailbox of the team');
  });
});
