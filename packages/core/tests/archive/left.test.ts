import { randomBytes, randomUUID } from 'node:crypto';
import { NOBODY } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import { accountOf, eraseDue, leave } from '../../src/accounts/index.ts';
import { agreeToPicture, openSlip, takeBackByCode } from '../../src/consent/index.ts';
import { forgetAgain, noteErased } from '../../src/gone.ts';
import { sealItem } from '../../src/reviews/index.ts';
import { memoryFiles } from '../../src/testing/index.ts';
import { DAY } from '../accounts/tools.ts';
import { FACES, reviews } from '../reviews/tools.ts';

const SAW = 'На снимката има дете, на което някой прави зло.';

/** A photograph of Boyan that everybody sees, and on which somebody agrees to be seen who has no account here. */
async function published() {
  const all = await reviews();
  const { boyan, iva, member, shelf, clock, database } = all;
  const tools = { ...all.tools, linkSecret: randomBytes(16).toString('hex') };
  const item = await shelf.begin({ showsLiving: true });
  const wish = { way: 'spoken', textVersion: 1, language: 'bg', hidden: false } as const;
  const slip = await agreeToPicture(member, { ...wish, item, id: randomUUID() }, tools);
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = touched_at, width = 1200, height = 800,
       hidden = $1, veiled = $1`,
    [FACES],
  );
  await all.send(item);
  await all.take(iva, item);
  await all.publish(iva, item);
  const account = async () => accountOf(await boyan.now(), tools);
  const goes = async (itemsStay = true) => {
    await leave(await boyan.now(), { itemsStay }, tools);
    clock.advance(14 * DAY);
    await eraseDue(tools);
  };
  return {
    ...{ ...all, tools, item, account, goes, slip: slip ?? '' },
    left: async () => {
      await goes();
      expect(await shelf.row(item)).toMatchObject({ state: 'published', member_id: NOBODY });
      return item;
    },
    rows: async (sql: string) => (await database.admin.query(sql)).rows as unknown[],
  };
}

describe('what everybody sees of the items of whoever leaves', () => {
  it('goes with them, unless they say that it stays', async () => {
    const { goes, rows } = await published();
    await goes(false);
    expect(await rows('SELECT FROM archive_item')).toEqual([]);
  });

  it('stays without them if they want that', async () => {
    const { left, rows } = await published();
    await left();
    expect(await rows('SELECT id, email, phone FROM member WHERE email IS NULL')).toEqual([
      { id: NOBODY, email: null, phone: null },
    ]);
  });

  it('can be decided anew for two weeks', async () => {
    const { account, boyan, tools } = await published();
    expect(await account()).toMatchObject({ itemsStay: false, itemsThatMayStay: 1 });
    await leave(await boyan.now(), { itemsStay: true }, tools);
    expect(await account()).toMatchObject({ itemsStay: true });
    await leave(await boyan.now(), { itemsStay: false }, tools);
    expect(await account()).toMatchObject({ itemsStay: false });
  });

  it('stays also when an older copy of the database comes back', async () => {
    const { goes, clock, database, item, shelf, rows, boyan } = await published();
    const gone = { database, files: memoryFiles(), clock };
    await goes();
    const [erased] = (await rows(
      "SELECT aggregate_id AS id, data FROM outbox WHERE name = 'member.erased'",
    )) as { id: string; data: Record<string, string> }[];
    await noteErased(erased?.id ?? '', erased?.data ?? {}, gone);
    // The copy is from before he asked.
    await database.admin.query(
      `INSERT INTO member (id, email, language) VALUES ('${boyan.id}', 'boyan@example.org', 'bg')`,
    );
    await database.admin.query(`
      SET session_replication_role = replica;
      UPDATE archive_item SET member_id = '${boyan.id}', calendar_by = '${boyan.id}';
      SET session_replication_role = origin;`);

    expect(await forgetAgain(gone)).toMatchObject({ members: 1 });

    expect(await shelf.row(item)).toMatchObject({ state: 'published', member_id: NOBODY });
    expect(await rows(`SELECT FROM member WHERE id = '${boyan.id}'`)).toEqual([]);
  });
});

describe('an item whose contributor has left us', () => {
  it('is removed when somebody on it changes their mind', async () => {
    const { left, slip, tools, stateOf } = await published();
    const item = await left();

    const [consent] = (await openSlip(slip, tools)).consents;
    await takeBackByCode({ code: slip, consent: consent?.id ?? '' }, tools);

    expect(await stateOf(item)).toBe('removed');
  });

  it('can be taken down and published again, and nobody is told', async () => {
    const { left, iva, take, takeDown, open, publish, stateOf, rows } = await published();
    const item = await left();
    const told = async () => [
      await rows('SELECT FROM notification'),
      await rows('SELECT FROM account_notice'),
    ];
    const before = await told();

    await takeDown(iva, item);
    await take(iva, item);
    expect(await open(iva, item)).toMatchObject({ hasLeft: true, member: null });
    await publish(iva, item);

    expect(await stateOf(item)).toBe('published');
    expect(await told()).toEqual(before);
    expect(await rows(`SELECT FROM role_grant WHERE member_id = '${NOBODY}'`)).toEqual([]);
  });

  it('cannot be sent back to anybody', async () => {
    const { left, iva, take, takeDown, sendBack, stateOf } = await published();
    const item = await left();
    await takeDown(iva, item);
    await take(iva, item);
    await expect(sendBack(iva, item)).rejects.toMatchObject({ code: 'conflict' });
    expect(await stateOf(item)).toBe('hidden');
  });

  it('is kept for the police without a contributor', async () => {
    const { left, iva, tools, rows } = await published();
    const item = await left();
    await sealItem(await iva.now(), { item, explanation: SAW }, tools);
    expect(await rows("SELECT kept->'contributor' AS who FROM item_seal")).toEqual([{ who: null }]);
  });
});
