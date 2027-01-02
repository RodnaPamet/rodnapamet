import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openPublicItem } from '../../src/archive/index.ts';
import { sendReport } from '../../src/reports/index.ts';
import { confirmDeath, listDeaths, openDeath } from '../../src/reviews/index.ts';
import { BELITSA, DONKA } from '../archive/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { reviews } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const CONFLICT = { code: 'conflict' };
/** Born too late to have certainly died by now. */
const RECENT = { ...DONKA, bornIn: 1930, diedIn: 2004 };

/** A photograph of Boyan that everybody sees, with somebody in it of whom only he says that she has died. */
async function shown(mentions: (typeof DONKA)[] = [RECENT]) {
  const all = await reviews();
  const { iva, database, tools } = all;
  const item = await all.waiting({ mentions });
  const publish = async () => {
    await all.take(iva, item);
    await all.publish(iva, item);
  };
  const { rows } = await database.admin.query<{ id: string }>('SELECT id FROM person_mention');
  const id = rows[0]?.id ?? '';
  return {
    ...{ ...all, item, id, publishIt: publish },
    list: async (who = iva) => (await listDeaths(await who.now(), {}, tools)).deaths,
    openIt: async (who = iva) => openDeath(await who.now(), id, tools),
    confirm: async (who = iva) =>
      confirmDeath(await who.now(), { id, knownFrom: 'printed' }, tools),
    /** The names that everybody can read. */
    names: async () =>
      (await openPublicItem(item, tools))?.mentions.map(({ name }) => name) ?? 'nothing',
  };
}

describe('somebody of whom only the contributor says that they have died', () => {
  it('is listed without a name, until one of us confirms it', async () => {
    const { item, id, publishIt, list, confirm, names, acts, iva, database } = await shown();
    await publishIt();
    expect(await names()).toEqual([]);
    expect(await list()).toEqual([
      { id, role: 'shown', item: { id: item, kind: 'photo', title: 'Жътва край реката' } },
    ]);
    await confirm();
    expect(await names()).toEqual([DONKA.name]);
    expect(await list()).toEqual([]);
    await expect(confirm()).rejects.toMatchObject(CONFLICT);
    const { rows } = await database.admin.query(
      "SELECT member_id, subject_id, reason FROM audit_log WHERE action = 'death_confirmed'",
    );
    expect(rows).toEqual([{ member_id: iva.id, subject_id: item, reason: 'printed' }]);
    expect(await acts()).not.toEqual([]);
  });

  it('is told to one of us by name, and our record says so', async () => {
    const { item, id, publishIt, openIt, iva, database } = await shown();
    await publishIt();
    expect(await openIt()).toEqual({
      ...{ id, role: 'shown', name: DONKA.name, bornIn: 1930, diedIn: 2004 },
      item: { id: item, kind: 'photo', title: 'Жътва край реката' },
    });
    const { rows } = await database.admin.query(
      "SELECT member_id, subject_id FROM audit_log WHERE action = 'death_opened'",
    );
    expect(rows).toEqual([{ member_id: iva.id, subject_id: item }]);
  });

  it('can be confirmed already while the item waits for its review', async () => {
    const { confirm, list, publishIt, names, take, iva, item, open } = await shown();
    expect(await list()).toEqual([]);
    await take(iva, item);
    expect((await open(iva, item)).mentions).toMatchObject([{ isDoubtful: true }]);
    await confirm();
    expect((await open(iva, item)).mentions[0]).not.toHaveProperty('isDoubtful');
    await publishIt();
    expect(await names()).toEqual([DONKA.name]);
  });

  it('is doubtful again after a report that they are alive', async () => {
    const { item, publishIt, confirm, tools, database, clock } = await shown();
    await publishIt();
    await confirm();
    await sendReport(
      {
        ...{ id: randomUUID(), item, kind: 'alive', language: 'bg', isTrue: true },
        explanation: 'Тя е жива и здрава.',
      },
      { ...tools, clock, linkSecret: 'only for this test, and long enough for it' },
    );
    const { rows } = await database.admin.query('SELECT confirmed_by FROM person_mention');
    expect(rows).toEqual([{ confirmed_by: null }]);
  });
});

describe('who confirms a death', () => {
  it('is one of us, and not whoever brought the item or looks after its settlement', async () => {
    const { ana, iva, boyan, staff, publishIt, confirm, openIt, list } = await shown();
    await publishIt();
    await expect(list(boyan)).rejects.toMatchObject(FORBIDDEN);
    await expect(openIt(boyan)).rejects.toMatchObject(FORBIDDEN);
    await expect(confirm(boyan)).rejects.toMatchObject(FORBIDDEN);
    await makeSteward(await ana.now(), (await iva.now()).member, BELITSA, staff.tools);
    expect(await list(iva)).toEqual([]);
    await expect(confirm(iva)).rejects.toMatchObject(FORBIDDEN);
    await confirm(ana);
  });

  it('has nothing to say about somebody who lived long ago, or is said to be alive', async () => {
    for (const mention of [DONKA, { ...RECENT, declared: 'living' as const, diedIn: null }]) {
      const { publishIt, list, confirm } = await shown([mention]);
      await publishIt();
      expect(await list()).toEqual([]);
      await expect(confirm()).rejects.toMatchObject(CONFLICT);
    }
  });

  it('hears that there is nobody with this number', async () => {
    const { iva, tools } = await shown();
    const nobody = openDeath(await iva.now(), randomUUID(), tools);
    await expect(nobody).rejects.toMatchObject({ code: 'not_found' });
  });
});
