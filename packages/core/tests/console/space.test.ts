import type { SpaceGiven } from '@rodnapamet/contracts';
import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { allowancesOf } from '../../src/allowances.ts';
import { giveSpace } from '../../src/console/index.ts';
import { team } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const REASON = 'Читалището носи целия си архив, 300 албума';
/** On the clock of the tests it is 1 March 2027. */
const MUCH: SpaceGiven = { gigabytes: 300, days: null, reason: REASON };
const USUAL = { used: 0, gigabytes: 20, until: null };
const DAY = 86_400_000;

async function spaces() {
  const all = await team();
  const { database, tools } = all;
  type Somebody = typeof all.ana;
  return {
    ...all,
    give: async (who: Somebody, id: string, change = MUCH) =>
      giveSpace(await who.now(), id, change, tools),
    found: async (id: string) => (await all.find(all.ana, { by: 'id', id }))?.space,
    /** What counts when the member brings a file. */
    mayBring: async (id: string) =>
      database.withSystem('Look what a member may bring', async (tx) => {
        const { gigabytes } = await allowancesOf(tx, id, tools.clock.now());
        return gigabytes;
      }),
  };
}

describe('the space of a member', () => {
  it('is as much as everybody has, and becomes more for good', async () => {
    const { give, found, mayBring, ana, boyan } = await spaces();
    expect(await found(boyan.id)).toEqual(USUAL);
    expect(await give(ana, boyan.id)).toEqual({ ...USUAL, gigabytes: 300 });
    expect(await found(boyan.id)).toEqual({ ...USUAL, gigabytes: 300 });
    expect(await mayBring(boyan.id)).toBe(300);
    expect(await mayBring(ana.id)).toBe(20);
  });

  it('becomes more for some days only', async () => {
    const { give, found, mayBring, clock, ana, boyan } = await spaces();
    const until = new Date(clock.now().getTime() + 2 * DAY).toISOString();
    expect(await give(ana, boyan.id, { ...MUCH, days: 2 })).toMatchObject({ until });
    clock.advance(2 * DAY - 1);
    expect(await found(boyan.id)).toEqual({ used: 0, gigabytes: 300, until });
    clock.advance(1);
    expect(await found(boyan.id)).toEqual(USUAL);
    expect(await mayBring(boyan.id)).toBe(20);
  });

  it('is what was said last, also if it is less', async () => {
    const { give, found, ana, boyan } = await spaces();
    await give(ana, boyan.id);
    expect(await give(ana, boyan.id, { ...MUCH, gigabytes: 50 })).toMatchObject({ gigabytes: 50 });
    expect(await give(ana, boyan.id, { ...MUCH, gigabytes: 20 })).toEqual(USUAL);
    expect(await found(boyan.id)).toEqual(USUAL);
  });

  it('does not touch how many trees somebody may have', async () => {
    const { give, database, tools, ana, boyan } = await spaces();
    await database.admin.query(
      `INSERT INTO extra_allowance (id, member_id, kind, amount, granted_at)
       VALUES ($1, $2, 'trees', 9, now())`,
      [randomUUID(), boyan.id],
    );
    await give(ana, boyan.id);
    const now = tools.clock.now();
    const all = await database.withSystem('Look', async (tx) => allowancesOf(tx, boyan.id, now));
    expect(all).toEqual({ trees: 9, gigabytes: 300 });
  });

  it('says how much of it is taken, and keeps what is there', async () => {
    const { give, database, ana, boyan } = await spaces();
    const item = randomUUID();
    await database.admin.query(
      `INSERT INTO archive_item (id, member_id, kind, begun_at, changed_at)
       VALUES ($1, $2, 'photo', now(), now())`,
      [item, boyan.id],
    );
    await database.admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint,
         begun_at, touched_at)
       VALUES ($1, $2, $3, 1, 'image/jpeg', 5000, $4, now(), now())`,
      [randomUUID(), item, boyan.id, randomBytes(32)],
    );
    expect(await give(ana, boyan.id)).toMatchObject({ used: 5000 });
    expect(await give(ana, boyan.id, { ...MUCH, gigabytes: 20 })).toMatchObject({ used: 5000 });
  });

  it('is written down with who changed it and why', async () => {
    const { give, record, ana, boyan } = await spaces();
    await give(ana, boyan.id);
    const { acts } = await record(ana, { to: boyan.id });
    expect(acts[0]).toMatchObject({
      action: 'space_given',
      by: { id: ana.id },
      purpose: 'help',
      reason: REASON,
    });
  });

  it('stays as it is if the change cannot be written down', async () => {
    const { give, database, ana, boyan } = await spaces();
    await give(ana, boyan.id, { ...MUCH, gigabytes: 50 });
    await database.admin.query(
      `REVOKE INSERT, INSERT (id, member_id, action, purpose, reason, subject_type, subject_id)
       ON audit_log FROM rodnapamet_app`,
    );
    await expect(give(ana, boyan.id)).rejects.toThrow();
    const { rows } = await database.admin.query<{ amount: number }>(
      `SELECT amount FROM extra_allowance WHERE member_id = $1 AND until IS NULL`,
      [boyan.id],
    );
    expect(rows).toEqual([{ amount: 50 }]);
  });

  it('is given by an admin only, and by nobody to themselves', async () => {
    const { give, mayBring, ana, iva, boyan } = await spaces();
    await expect(give(iva, boyan.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(give(boyan, boyan.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(give(ana, ana.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(give(ana, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    expect(await mayBring(boyan.id)).toBe(20);
  });
});
