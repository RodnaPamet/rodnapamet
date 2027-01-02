import { randomUUID } from 'node:crypto';
import {
  MOST_PRIVATE_LINKS,
  PRIVATE_LINK_DAYS,
  VISITOR,
  type HiddenPlace,
  type Member,
  type Viewer,
} from '@rodnapamet/domain';
import { itemToShow } from '@rodnapamet/db';
import { newMember } from '@rodnapamet/db/testing';
import { PLANTERS } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  countVisit,
  leaveOut,
  listLinks,
  lookThrough,
  openLink,
  PRIVATE_SECONDS,
  removeOwnItem,
  sendItem,
  shareItem,
  takeItemBack,
  tidyArchive,
  wayToSharedPage,
  wayToSharedSound,
  withdrawLink,
  type MentionWish,
  type NewLink,
} from '../../src/archive/index.ts';
import { madeUpPhoto, testLinks } from '../../src/testing/index.ts';
import { DONKA, fileArchive, granny, recordingArchive } from './tools.ts';

const DAY = 24 * 60 * 60 * 1000;
const { signal } = new AbortController();
const FACE: HiddenPlace = { x: 500, y: 300, radius: 40 };
const NOT_THERE = { code: 'not_found' };

/** Somebody made up who may be alive. */
const RADA: MentionWish = {
  ...{ role: 'named', name: 'Рада Примерова', declared: 'unknown', position: null },
  ...{ bornIn: 1960, diedIn: null },
};

type Archive = Awaited<ReturnType<typeof fileArchive>>;

/** What somebody does with the links of an item. */
function linking(all: Pick<Archive, 'ana' | 'boyan' | 'clock' | 'database'>, item: string) {
  const tools = { ...all, links: testLinks };
  const share = (member = all.ana) => shareItem(member, item, tools);
  const open = ({ token }: Pick<NewLink, 'token'>, member: Member = all.boyan) =>
    openLink(member, token, tools);
  const look = (link: string, member: Member = all.boyan) => lookThrough(member, link, tools);
  const page = (link: string, member: Member = all.boyan) =>
    wayToSharedPage(member, { link, number: 1, name: 'small' }, tools);
  const sound = (link: string, member: Member = all.boyan) =>
    wayToSharedSound(member, { link, number: 1 }, tools);
  const list = (member = all.ana) => listLinks(member, item, tools);
  const withdraw = (link: string, member = all.ana) => withdrawLink(member, { item, link }, tools);
  /** A link that Boyan has opened. */
  const given = async () => open(await share());
  return { share, open, look, page, sound, list, withdraw, given };
}

/** A draft of Ana with a photograph that we have looked at. */
async function world() {
  const all = await fileArchive();
  const item = await all.draft();
  await all.keep(item, { mentions: [DONKA, RADA] });
  const file = await all.bring(item, madeUpPhoto());
  const tools = { ...all.tools, signal, links: testLinks };
  await checkFile(file, tools);
  const publish = async () => {
    await sendItem(all.ana, item, tools);
    await all.move(item, 'server', 'processing');
    await all.move(item, 'server', 'published');
  };
  const count = async (table: 'item_link' | 'item_views') => {
    const { rows } = await all.database.admin.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table}`,
    );
    return rows[0]?.n;
  };
  return { ...all, ...linking(all, item), tools, item, file, publish, count };
}

describe('a private link', () => {
  it('shows a draft to the member who opens it, as everybody would see it', async () => {
    const { item, look, open, share } = await world();
    const made = await share();
    expect(made.token).toMatch(/^[\w-]{43}$/);
    const link = await open(made);
    expect(link).toBe(made.id);
    const seen = await look(link);
    expect(seen).toMatchObject({
      isPublic: false,
      item: {
        kind: 'photo',
        title: 'Жътва край реката',
        isForLibraries: false,
        pictures: [{ first: 1 }],
      },
    });
    // Somebody who may be alive is not named, and the contributor does not stand there either.
    expect(JSON.stringify(seen)).toContain(DONKA.name);
    expect(JSON.stringify(seen)).not.toContain(RADA.name);
    expect(JSON.stringify(seen)).not.toContain(item);
    // It can be opened again and again.
    expect(await open(made)).toBe(link);
  });

  it('leads to the pictures for a minute, and never to the original', async () => {
    const { clock, file, given, page } = await world();
    const way = await page(await given());
    expect(way.address).toMatch(new RegExp(`/${file}/.*[?]for=${String(PRIVATE_SECONDS)}$`));
    expect(Date.parse(way.until) - clock.now().getTime()).toBe(PRIVATE_SECONDS * 1000);
  });

  it('stops working the moment it is taken back', async () => {
    const { count, given, list, look, page, withdraw } = await world();
    const link = await given();
    await look(link);
    await withdraw(link);
    await expect(look(link)).rejects.toMatchObject(NOT_THERE);
    await expect(page(link)).rejects.toMatchObject(NOT_THERE);
    await expect(withdraw(link)).rejects.toMatchObject(NOT_THERE);
    expect(await list()).toEqual([]);
    expect(await count('item_link')).toBe(0);
  });

  it('cannot be opened either once it is taken back', async () => {
    const { open, share, withdraw } = await world();
    const made = await share();
    await withdraw(made.id);
    await expect(open(made)).rejects.toMatchObject(NOT_THERE);
  });

  it('belongs to the first member who opens it, and to nobody else', async () => {
    const { database, look, open, page, share } = await world();
    const vera = newMember();
    await PLANTERS['member']?.(database, vera);
    const made = await share();
    const link = await open(made);
    await expect(open(made, vera)).rejects.toMatchObject(NOT_THERE);
    await expect(look(link, vera)).rejects.toMatchObject(NOT_THERE);
    await expect(page(link, vera)).rejects.toMatchObject(NOT_THERE);
    await expect(open({ token: 'x'.repeat(43) }, vera)).rejects.toMatchObject(NOT_THERE);
  });

  it('is opened by one of two who come at the same moment', async () => {
    const { boyan, database, open, share } = await world();
    const vera = newMember();
    await PLANTERS['member']?.(database, vera);
    const made = await share();
    const both = await Promise.allSettled([open(made, boyan), open(made, vera)]);
    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
  });

  it('is not for the contributor, who has a page for it', async () => {
    const { ana, open, share } = await world();
    const made = await share();
    await expect(open(made, ana)).rejects.toMatchObject({ code: 'conflict' });
    expect(await open(made)).toBe(made.id);
  });

  it('shows nothing to anybody who does not come through it', async () => {
    const { boyan, database, given, item } = await world();
    await given();
    const seen = await database.withViewer(boyan, async (tx) => ({
      shown: await itemToShow(tx, item),
      own: await tx.archiveItem.count({ where: { id: item } }),
      links: await tx.itemLink.count(),
    }));
    expect(seen).toEqual({ shown: undefined, own: 0, links: 0 });
  });

  it('ends if nobody opens it in time, and goes with the next cleaning', async () => {
    const { clock, count, list, open, share, tools } = await world();
    const [late, kept] = [await share(), await share()];
    const link = await open(kept);
    clock.advance(PRIVATE_LINK_DAYS * DAY);
    await expect(open(late)).rejects.toMatchObject(NOT_THERE);
    expect((await list()).map(({ id }) => id)).toEqual([link]);
    expect(await count('item_link')).toBe(2);
    await tidyArchive(tools);
    expect(await count('item_link')).toBe(1);
    expect(await open(kept)).toBe(link);
  });

  it('tells the contributor who has opened it, if they have a name', async () => {
    const { boyan, clock, database, list, open, share } = await world();
    const first = await share();
    clock.advance(1000);
    const second = await share();
    await open(first);
    const [made, later] = [new Date(clock.now().getTime() - 1000), clock.now()];
    const ends = (from: Date) => new Date(from.getTime() + PRIVATE_LINK_DAYS * DAY);
    expect(await list()).toEqual([
      { id: second.id, madeAt: later, endsAt: ends(later), openedAt: null, openedBy: null },
      { id: first.id, madeAt: made, endsAt: ends(made), openedAt: later, openedBy: null },
    ]);
    await PLANTERS['profile']?.(database, boyan);
    const { rows } = await database.admin.query<{ name: string }>('SELECT name FROM profile');
    expect((await list())[1]?.openedBy).toBe(rows[0]?.name);
  });

  it('leads to the page of the item once everybody can see it', async () => {
    const { given, item, look, page, publish, share } = await world();
    const link = await given();
    await publish();
    expect(await look(link)).toEqual({ id: item, isPublic: true });
    expect((await page(link)).address).toContain('small');
    await expect(share()).rejects.toMatchObject({ code: 'conflict' });
  });

  it('shows no picture whose copy still has what the contributor wants to hide', async () => {
    const { ana, file, given, item, keep, look, page, tools } = await world();
    const link = await given();
    await keep(item, { showsLiving: true, hidden: [{ file, places: [FACE] }] });
    await expect(look(link)).rejects.toMatchObject(NOT_THERE);
    await expect(page(link)).rejects.toMatchObject(NOT_THERE);
    await sendItem(ana, item, tools);
    await leaveOut(file, tools);
    await look(link);
    // The copy without the face lies under another name.
    expect((await page(link)).address).not.toContain(`${file}/small?`);
  });

  it('stops for an item that we have hidden or sent back', async () => {
    const { database, given, item, look, share } = await world();
    const link = await given();
    await look(link);
    await database.admin.query('UPDATE archive_item SET watched = true WHERE id = $1', [item]);
    await expect(look(link)).rejects.toMatchObject(NOT_THERE);
    await expect(share()).rejects.toMatchObject({ code: 'conflict' });
  });

  it('is gone with the item, and stays when the contributor only takes it back', async () => {
    const { ana, count, given, item, look, publish, tools } = await world();
    const link = await given();
    await publish();
    await takeItemBack(ana, item, tools);
    expect(await look(link)).toMatchObject({ isPublic: false });
    await removeOwnItem(ana, item, tools);
    expect(await count('item_link')).toBe(0);
    await expect(look(link)).rejects.toMatchObject(NOT_THERE);
  });

  it('is made by the contributor only, of an item with a title', async () => {
    const { ana, boyan, list, share, tools, draft } = await world();
    await expect(share(boyan)).rejects.toMatchObject(NOT_THERE);
    await expect(list(boyan)).rejects.toMatchObject(NOT_THERE);
    const empty = await draft();
    await expect(shareItem(ana, empty, tools)).rejects.toMatchObject({ code: 'conflict' });
    await expect(shareItem(ana, randomUUID(), tools)).rejects.toMatchObject(NOT_THERE);
  });

  it('is one of a few, and those that have ended do not count', async () => {
    const { clock, share } = await world();
    for (let count = 0; count < MOST_PRIVATE_LINKS; count += 1) await share();
    await expect(share()).rejects.toMatchObject({ code: 'rate_limited' });
    clock.advance(PRIVATE_LINK_DAYS * DAY);
    await share();
  });
});

describe('a private link to a recording', () => {
  it('leads to what everybody would hear, with nobody named who has not agreed', async () => {
    const all = await recordingArchive();
    await all.tell({ speakers: [granny()] });
    const { given, look, page, sound } = linking(all, all.item);
    const link = await given();
    const seen = await look(link);
    expect(seen).toMatchObject({
      item: { kind: 'audio', form: 'talk', isWritten: false, sounds: [{ seconds: 600 }] },
    });
    expect(JSON.stringify(seen)).not.toContain('Примерова');
    expect((await sound(link)).address).toContain(`for=${String(PRIVATE_SECONDS)}`);
    await expect(page(link)).rejects.toMatchObject(NOT_THERE);
  });

  it('is silent while our copy still has what nobody shall hear', async () => {
    const all = await recordingArchive();
    const { given, look, sound } = linking(all, all.item);
    const link = await given();
    await all.tell({ muted: [{ file: all.file, moments: [{ from: 10, to: 20 }] }] });
    await expect(look(link)).rejects.toMatchObject(NOT_THERE);
    await expect(sound(link)).rejects.toMatchObject(NOT_THERE);
  });
});

describe('the visits to an item', () => {
  const seen = async (all: Awaited<ReturnType<typeof world>>) =>
    all.database.withViewer(all.ana, (tx) =>
      tx.itemViews.findFirst({ where: { itemId: all.item }, select: { views: true } }),
    );

  it('are counted for everybody but the contributor, without a trace of who it was', async () => {
    const all = await world();
    await all.publish();
    const visit = (viewer: Viewer) => countVisit(viewer, all.item, all);
    await visit(all.ana);
    expect(await seen(all)).toBeNull();
    await Promise.all([visit(VISITOR), visit(VISITOR), visit(all.boyan)]);
    expect(await seen(all)).toEqual({ views: 3 });
    const { rows } = await all.database.admin.query('SELECT * FROM item_views');
    expect(rows).toEqual([{ item_id: all.item, member_id: all.ana.id, views: 3 }]);
    const others = await all.database.withViewer(all.boyan, (tx) => tx.itemViews.count());
    expect(others).toBe(0);
  });

  it('do not count while the item is not public, and go with it', async () => {
    const all = await world();
    await countVisit(all.boyan, all.item, all);
    await countVisit(all.boyan, randomUUID(), all);
    expect(await all.count('item_views')).toBe(0);
    await all.publish();
    await countVisit(all.boyan, all.item, all);
    await removeOwnItem(all.ana, all.item, all.tools);
    expect(await all.count('item_views')).toBe(0);
  });
});
