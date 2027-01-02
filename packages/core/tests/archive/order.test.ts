import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  beginItem,
  orderFiles,
  sendItem,
  takeItemBack,
  type ItemDraft,
} from '../../src/archive/index.ts';
import { archive, DONKA } from './tools.ts';

/** An item of Ana with pages that we have looked at, in the order in which they have come. */
async function pages(count: number, changes: Partial<ItemDraft> = { kind: 'document' }) {
  const all = await archive();
  const item = await beginItem(all.ana, { kind: 'photo' }, all.tools);
  await all.keep(item, changes);
  const files: string[] = [];
  for (let at = 1; at <= count; at += 1) files.push(await all.plantFile(item, 'ready', at));

  const order = (wish: readonly (string | undefined)[], member: Member = all.ana) =>
    orderFiles(member, item, wish as readonly string[], all.tools);
  const now = async () => (await all.open(item)).files.map(({ id }) => id);
  return { ...all, item, files, order, now };
}

const wrongIn = (part: string) => ({ code: 'bad_request', details: { fields: [`body.${part}`] } });

describe('the order of the pages of a draft', () => {
  it('is the one in which whoever brought them has named them last', async () => {
    const { files, order, now } = await pages(3);
    const [one, two, three] = files;
    expect(await now()).toEqual([one, two, three]);

    await order([three, one, two]);
    expect(await now()).toEqual([three, one, two]);

    await order([three, two, one]);
    expect(await now()).toEqual([three, two, one]);
  });

  it('leaves alone what is not checked yet', async () => {
    const { item, files, order, now, plantFile } = await pages(2);
    const [one, two] = files;
    const waits = await plantFile(item, 'arrived', 3);

    await order([two, one]);
    expect(await now()).toEqual([two, one, waits]);
  });

  it('names each checked page once, and nothing else', async () => {
    const { item, files, order, now, plantFile } = await pages(2);
    const [one, two] = files;
    const waits = await plantFile(item, 'arrived', 3);

    for (const wish of [[one], [one, one], [one, two, two], [one, waits], [two, randomUUID()]])
      await expect(order(wish)).rejects.toMatchObject(wrongIn('files'));
    expect(await now()).toEqual([one, two, waits]);
  });

  it('keeps the first picture first while somebody is pointed out in it', async () => {
    const { item, files, order, now, keep } = await pages(3, { kind: 'album', mentions: [DONKA] });
    const [one, two, three] = files;

    await expect(order([two, one, three])).rejects.toMatchObject(wrongIn('first'));
    await order([one, three, two]);
    expect(await now()).toEqual([one, three, two]);

    await keep(item, { kind: 'album', mentions: [{ ...DONKA, position: null }] });
    await order([two, one, three]);
    expect(await now()).toEqual([two, one, three]);
  });

  it('can be changed again only once a sent item is a draft again', async () => {
    const { ana, item, files, order, now, tools } = await pages(2, {});
    const [one, two] = files;
    await sendItem(ana, item, tools);
    await expect(order([two, one])).rejects.toMatchObject({ code: 'conflict' });

    await takeItemBack(ana, item, tools);
    await order([two, one]);
    expect(await now()).toEqual([two, one]);
  });

  it('is nobody else’s to change', async () => {
    const { boyan, files, order, now, database, item } = await pages(2);
    const [one, two] = files;
    await expect(order([two, one], boyan)).rejects.toMatchObject({ code: 'not_found' });

    const byHand = 'UPDATE archive_file SET position = 9 WHERE item_id = $1';
    expect(
      (await database.as('rodnapamet_app', boyan.id, byHand.replace('$1', `'${item}'`))).rowCount,
    ).toBe(0);
    expect(await now()).toEqual([one, two]);
  });
});
