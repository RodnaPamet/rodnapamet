import { newMember, testDatabase } from '@rodnapamet/db/testing';
import { PLANTERS, plantAreas } from '@rodnapamet/db/testing/planters';
import type { ItemFacts, ItemState, Mover } from '@rodnapamet/domain';
import {
  beginItem,
  keepDraft,
  moveItem,
  openOwnItem,
  sendItem,
  type ItemDraft,
  type MentionWish,
} from '../../src/archive/index.ts';
import { testClock } from '../../src/testing/index.ts';

export const [TRYAVNA, BELITSA, MERGED] = ['11', '12', '15'];

/** A made-up photograph of which everything has been told. */
export const FACTS: ItemFacts = {
  ...{ kind: 'photo', title: 'Жътва край реката', description: 'Намерена в стар куфар.' },
  ...{ dated: 'лятото на 1903 г.', date: { edtf: '1903-07', calendar: 'unknown' } },
  ...{ settlements: [BELITSA], holder: 'contributor', institution: null, source: null },
  ...{ rights: 'author_unknown', rightsNote: null, language: null, showsLiving: false },
};

export const PHOTO: ItemDraft = { ...FACTS, mentions: [] };

/** Somebody made up who stands in the middle of the photograph. */
export const DONKA: MentionWish = {
  ...{ role: 'shown', name: 'Донка Примерова', declared: 'deceased', bornIn: 1880, diedIn: 1951 },
  position: { x: 500, y: 300 },
};

/** Ana and Boyan, who bring things to the archive. */
export async function archive() {
  const [database, clock] = [await testDatabase(), testClock()];
  await plantAreas(database);
  const [ana, boyan] = [newMember(), newMember()];
  for (const member of [ana, boyan]) await PLANTERS['member']?.(database, member);
  const tools = { database, clock };

  const open = (id: string, member = ana) => openOwnItem(member, id, tools);
  const keep = (id: string, changes: Partial<ItemDraft> = {}, member = ana) =>
    keepDraft(member, id, { ...PHOTO, ...changes }, tools);
  const begin = async (changes: Partial<ItemDraft> = {}) => {
    const id = await beginItem(ana, 'photo', tools);
    await keep(id, changes);
    return id;
  };
  /** Moves an item as our programs or our team do. */
  const move = (id: string, mover: Mover, to: ItemState) =>
    database.withSystem('A test of the archive', (tx) =>
      moveItem(tx, mover, { id, to, now: clock.now() }),
    );
  /** An item that everybody can see. */
  const published = async (changes: Partial<ItemDraft> = {}) => {
    const id = await begin(changes);
    await sendItem(ana, id, tools);
    await move(id, 'server', 'processing');
    await move(id, 'server', 'published');
    return id;
  };
  /** Everything that the database keeps of an item. */
  const row = async (id: string) =>
    (
      await database.admin.query<Record<string, unknown>>(
        `SELECT *, earliest::text, latest::text FROM archive_item WHERE id = $1`,
        [id],
      )
    ).rows[0];
  /** How many rows tell of an item, beside its own. */
  const rest = async () =>
    (
      await database.admin.query<{ people: number; places: number }>(
        `SELECT (SELECT count(*)::int FROM person_mention) AS people,
          (SELECT count(*)::int FROM archive_item_settlement) AS places`,
      )
    ).rows[0];
  return { ana, boyan, database, clock, tools, open, keep, begin, move, published, row, rest };
}
