import type { CorrectionWish } from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import {
  decideCorrection,
  listCorrections,
  listOwnCorrections,
  listVersions,
  openPage,
  restoreVersion,
  suggestCorrection,
} from '../../src/corrections/index.ts';
import { team } from '../console/tools.ts';
import { happened } from '../notifications/happened.ts';
import { makeSteward } from '../stewards/tools.ts';

const [TRYAVNA, BELITSA, OHRID] = ['11', '12', '10000'];
const SOURCE = 'Разказа ми го баба Донка, родена там.';
const FORMER = { language: 'bg', kind: 'former', since: null, until: 1934 } as const;
const TREVNENTSI = { ...FORMER, name: 'Тревненци', until: null };
const HISTORY = {
  text: 'Селото е основано от преселници, дошли през Балкана.',
  source: 'Летописна книга на църквата, 1882 г.',
};

/** Our team, Daria, who has an ordinary account, and Boyan, who looks after the village of Белица. */
async function village() {
  const all = await team();
  const { tools, database, join, signedIn, addApp, ana, boyan } = all;
  await plantAreas(database);
  await plantNames(database);
  await addApp(boyan.session);
  await makeSteward(await ana.now(), (await boyan.now()).member, BELITSA, tools);
  const session = await join('daria@example.org');
  const { member } = await signedIn(session);
  const daria = { session, id: member.id, now: () => signedIn(session) };

  type Somebody = typeof ana;
  const open = async (who: Somebody, settlement: string = BELITSA) =>
    openPage(await who.now(), settlement, tools);
  const waiting = async (who: Somebody, wish: Parameters<typeof listCorrections>[1] = {}) =>
    listCorrections(await who.now(), wish, tools);
  const own = async (who: Somebody, wish: Parameters<typeof listOwnCorrections>[1] = {}) =>
    listOwnCorrections((await who.now()).member, wish, tools);

  /** What somebody would like to see on a page instead of what they see there now. */
  const suggest = async (
    who: Somebody,
    wish: Partial<CorrectionWish['facts']>,
    { settlement = BELITSA, source = SOURCE, version }: SuggestionInTest = {},
  ) => {
    const page = await open(who, settlement);
    const facts = { ...page.facts, ...wish };
    const { member: from } = await who.now();
    await suggestCorrection(
      from,
      settlement,
      { version: version ?? page.version, facts, source },
      tools,
    );
    return String((await own(who)).corrections[0]?.id);
  };
  const decide = async (who: Somebody, id: string, reason?: string) =>
    decideCorrection(
      await who.now(),
      id,
      reason === undefined ? { decision: 'accept' } : { decision: 'decline', reason },
      tools,
    );
  const versions = async (who: Somebody, wish: Parameters<typeof listVersions>[2] = {}) =>
    listVersions(await who.now(), BELITSA, wish, tools);
  const restore = async (who: Somebody, number: number, version: number) =>
    restoreVersion(await who.now(), BELITSA, { number, version }, tools);
  return { ...all, daria, open, suggest, waiting, own, decide, versions, restore };
}

interface SuggestionInTest {
  readonly settlement?: string;
  readonly source?: string;
  readonly version?: number;
}

describe('what a member can correct', () => {
  it('is what the page of a settlement says', async () => {
    const { open, daria, boyan, ana } = await village();
    expect(await open(daria)).toEqual({
      place: { id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' },
      language: null,
      version: 1,
      facts: {
        ours: null,
        point: { latitude: 42.9, longitude: 25.5 },
        names: [{ ...TREVNENTSI, source: 'wikidata' }],
        history: null,
      },
      canDecide: false,
    });
    expect((await open(boyan)).canDecide).toBe(true);
    expect((await open(boyan, TRYAVNA)).canDecide).toBe(false);
    expect((await open(ana, TRYAVNA)).canDecide).toBe(true);
    expect(await open(daria, OHRID)).toMatchObject({
      language: 'mk',
      facts: { ours: 'Охрид', names: [{ name: 'Ohri', kind: 'foreign' }] },
    });
  });

  it('is nothing where there is no page', async () => {
    const { open, daria } = await village();
    await expect(open(daria, '99')).rejects.toMatchObject({ code: 'not_found' });
    await expect(open(daria, '15')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('a suggested correction', () => {
  it('waits until somebody decides, and the page stays as it is', async () => {
    const { suggest, own, open, daria, iva, clock } = await village();
    const sentAt = clock.now().toISOString();
    const id = await suggest(daria, { history: HISTORY });
    expect(await own(daria)).toEqual({
      corrections: [
        {
          id,
          place: { id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' },
          sentAt,
          changes: { history: { before: null, after: HISTORY } },
          source: SOURCE,
          state: 'waiting',
          decidedAt: null,
          reason: null,
        },
      ],
      next: null,
    });
    expect((await open(daria)).facts.history).toBeNull();
    expect(await own(iva)).toEqual({ corrections: [], next: null });
  });

  it('is refused if the page has changed since they saw it', async () => {
    const { suggest, daria } = await village();
    await expect(suggest(daria, { history: HISTORY }, { version: 2 })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('names what cannot be so', async () => {
    const { suggest, daria } = await village();
    await expect(suggest(daria, { point: null, ours: 'Белица' })).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.facts.ours', 'body.facts.point'] },
    });
    await expect(suggest(daria, {})).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.facts'] },
    });
  });

  it('is one of twenty that a member can have waiting', async () => {
    const { suggest, own, daria, iva, clock, decide } = await village();
    for (const year of Array.from({ length: 20 }, (_, index) => 1900 + index)) {
      clock.advance(1000);
      await suggest(daria, { names: [{ ...FORMER, name: 'Тревненци', since: year }] });
    }
    await expect(suggest(daria, { history: HISTORY })).rejects.toMatchObject({
      code: 'rate_limited',
    });
    const { corrections } = await own(daria);
    await decide(iva, String(corrections[0]?.id), 'Годината не е вярна.');
    const last = await suggest(daria, { history: HISTORY });

    // Now there are twenty-one, which is more than one page of the list.
    const first = await own(daria, { settlement: BELITSA });
    expect(first.corrections).toHaveLength(20);
    expect(first.next).toBe(first.corrections[19]?.id);
    const rest = await own(daria, { after: String(first.next) });
    expect(rest.corrections).toHaveLength(1);
    expect(rest.next).toBeNull();
    expect([...first.corrections, ...rest.corrections].map(({ id }) => id)).toContain(last);
    expect((await own(daria, { settlement: TRYAVNA })).corrections).toEqual([]);
  });
});

describe('the corrections that wait', () => {
  it('are shown to the team with their sender, and to a steward without', async () => {
    const { suggest, waiting, daria, iva, boyan, clock } = await village();
    const inVillage = await suggest(daria, { history: HISTORY });
    clock.advance(1000);
    const inTown = await suggest(boyan, { history: HISTORY }, { settlement: TRYAVNA });
    const all = await waiting(iva);
    expect(all.corrections).toMatchObject([
      { id: inVillage, member: daria.id, isYours: false, fits: true, source: SOURCE },
      { id: inTown, member: boyan.id, isYours: false, fits: true },
    ]);
    expect((await waiting(iva, { settlement: TRYAVNA })).corrections).toHaveLength(1);
    expect(await waiting(boyan)).toMatchObject({
      corrections: [{ id: inVillage, member: null, isYours: false }],
      next: null,
    });
  });

  it('are nobody else’s business', async () => {
    const { suggest, waiting, daria, boyan } = await village();
    await suggest(daria, { history: HISTORY });
    await expect(waiting(daria)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(waiting(daria, { settlement: BELITSA })).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(waiting(boyan, { settlement: TRYAVNA })).rejects.toMatchObject({
      code: 'forbidden',
    });
  });

  it('come twenty at a time, the oldest first', async () => {
    const { suggest, waiting, daria, boyan, clock } = await village();
    const ids: string[] = [];
    for (const [index, who] of [...Array<typeof daria>(20).fill(daria), boyan].entries()) {
      ids.push(
        await suggest(who, { names: [{ ...FORMER, name: 'Тревненци', since: 1900 + index }] }),
      );
      clock.advance(1000);
    }
    const first = await waiting(boyan);
    expect(first.corrections.map(({ id }) => id)).toEqual(ids.slice(0, 20));
    const rest = await waiting(boyan, { after: String(first.next) });
    expect(rest).toMatchObject({ corrections: [{ id: ids[20], isYours: true }], next: null });
  });

  it('say so when they no longer go together with the page', async () => {
    const { suggest, waiting, decide, daria, boyan, database, clock } = await village();
    const first = await suggest(daria, { history: HISTORY });
    const late = await suggest(boyan, { history: { ...HISTORY, source: 'Книга за селото' } });
    clock.advance(1000);
    const other = await suggest(boyan, { names: [] });
    await decide(boyan, first);
    const fits = Object.fromEntries(
      (await waiting(boyan)).corrections.map((correction) => [correction.id, correction.fits]),
    );
    expect(fits).toEqual({ [late]: false, [other]: true });
    await expect(decide(boyan, late)).rejects.toMatchObject({ code: 'conflict' });

    // The village has become a part of the town, so it has no page any more.
    await database.admin.query(
      `UPDATE settlement SET status = 'merged', merged_into = '11' WHERE id = '12'`,
    );
    expect((await waiting(boyan)).corrections.map((correction) => correction.fits)).toEqual([
      false,
      false,
    ]);
    await expect(decide(boyan, other)).rejects.toMatchObject({ code: 'conflict' });
    await decide(boyan, other, 'Селото вече е част от града.');
  });
});

describe('a decision', () => {
  it('puts the correction on the page', async () => {
    const { suggest, decide, open, own, record, daria, boyan, ana, clock, database } =
      await village();
    const id = await suggest(daria, {
      history: HISTORY,
      names: [{ ...FORMER, name: 'Тревненци' }],
      point: { latitude: 42.91, longitude: 25.51 },
    });
    clock.advance(60_000);
    await decide(boyan, id);
    expect(await open(daria)).toMatchObject({
      version: 2,
      facts: {
        history: HISTORY,
        names: [{ name: 'Тревненци', until: 1934, source: 'members' }],
        point: { latitude: 42.91, longitude: 25.51 },
      },
    });
    const decidedAt = clock.now().toISOString();
    expect((await own(daria)).corrections).toMatchObject([
      { id, state: 'accepted', decidedAt, reason: null },
    ]);
    expect((await record(ana)).acts[0]).toMatchObject({
      action: 'correction_accepted',
      settlement: { id: BELITSA, name: 'Белица' },
      by: { id: boyan.id },
      to: null,
    });
    expect(await happened(database)).toEqual([`correction_accepted ${daria.id} ${BELITSA}`]);
  });

  it('or declines it, and says why', async () => {
    const { suggest, decide, open, own, record, daria, iva, ana, database } = await village();
    const id = await suggest(daria, { history: HISTORY });
    await decide(iva, id, 'Книгата говори за друго село.');
    expect((await open(daria)).version).toBe(1);
    expect((await own(daria)).corrections).toMatchObject([
      { id, state: 'declined', reason: 'Книгата говори за друго село.' },
    ]);
    expect((await record(ana)).acts[0]).toMatchObject({ action: 'correction_declined' });
    expect(await happened(database)).toEqual([`correction_declined ${daria.id} ${BELITSA}`]);
  });

  it('is made once', async () => {
    const { suggest, decide, daria, iva, boyan, database } = await village();
    const id = await suggest(daria, { history: HISTORY });
    const both = await Promise.allSettled([decide(iva, id), decide(boyan, id, 'Не е вярно това.')]);
    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    await expect(decide(iva, id)).rejects.toMatchObject({ code: 'conflict' });
    await expect(decide(iva, crypto.randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    expect(await happened(database)).toHaveLength(1);
  });

  it('is no news for those who have suggested it themselves', async () => {
    const { suggest, decide, boyan, iva, database } = await village();
    await decide(boyan, await suggest(boyan, { history: HISTORY }));
    await decide(iva, await suggest(iva, { history: null }), 'Не е вярно това.');
    expect(await happened(database)).toEqual([]);
  });
});

describe('a steward', () => {
  it('cannot act on the neighbouring village', async () => {
    const { suggest, decide, daria, boyan, iva, tools, open } = await village();
    const id = await suggest(daria, { history: HISTORY }, { settlement: TRYAVNA });
    const now = await boyan.now();
    await expect(decide(boyan, id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(decide(boyan, id, 'Не е вярно това.')).rejects.toMatchObject({
      code: 'forbidden',
    });
    // One that is not there gets them the same answer, so they learn nothing about the neighbours.
    await expect(decide(boyan, crypto.randomUUID())).rejects.toMatchObject({ code: 'forbidden' });
    await decide(iva, id);
    await expect(listVersions(now, TRYAVNA, {}, tools)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(
      restoreVersion(now, TRYAVNA, { number: 1, version: 2 }, tools),
    ).rejects.toMatchObject({ code: 'forbidden' });
    expect((await open(daria, TRYAVNA)).version).toBe(2);
  });

  it('cannot act anywhere once they are no longer one', async () => {
    const { suggest, decide, daria, boyan, database } = await village();
    const id = await suggest(daria, { history: HISTORY });
    await database.admin.query(`UPDATE role_grant SET ended_at = granted_at WHERE member_id = $1`, [
      boyan.id,
    ]);
    await expect(decide(boyan, id)).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('the versions of a page', () => {
  /** A page that has been corrected twice. */
  async function corrected() {
    const all = await village();
    const { suggest, decide, daria, boyan, clock } = all;
    await decide(boyan, await suggest(daria, { history: HISTORY }));
    clock.advance(1000);
    await decide(boyan, await suggest(daria, { names: [] }, { source: 'Държавен вестник' }));
    return all;
  }

  it('are none before somebody corrects it', async () => {
    const { versions, boyan, daria } = await village();
    expect(await versions(boyan)).toEqual({ versions: [], next: null });
    await expect(versions(daria)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('are kept with what each says and why', async () => {
    const { versions, boyan, clock } = await corrected();
    const { versions: all, next } = await versions(boyan);
    expect(next).toBeNull();
    expect(all).toMatchObject([
      {
        ...{ number: 3, source: 'Държавен вестник', restored: null },
        madeAt: clock.now().toISOString(),
        facts: { names: [], history: HISTORY },
      },
      { number: 2, source: SOURCE, facts: { names: [{ name: 'Тревненци' }], history: HISTORY } },
      { number: 1, source: null, restored: null, facts: { history: null } },
    ]);
    expect((await versions(boyan, { before: '2' })).versions).toHaveLength(1);
  });

  it('come back in one action, whichever it is', async () => {
    const { versions, restore, open, record, boyan, daria, ana } = await corrected();
    const all = (await versions(boyan)).versions;
    let last = 3;
    for (const number of [1, 2, 3]) {
      await restore(boyan, number, last);
      last += 1;
      const page = await open(daria);
      expect(page.version).toBe(last);
      expect(page.facts).toEqual(all.find((version) => version.number === number)?.facts);
    }
    expect((await versions(boyan)).versions[0]).toMatchObject({
      ...{ number: 6, source: null, restored: 3 },
    });
    expect((await record(ana)).acts[0]).toMatchObject({
      action: 'page_restored',
      settlement: { id: BELITSA },
    });
  });

  it('come back only onto the page that somebody saw', async () => {
    const { restore, boyan, daria } = await corrected();
    await expect(restore(boyan, 1, 2)).rejects.toMatchObject({ code: 'conflict' });
    await expect(restore(boyan, 3, 3)).rejects.toMatchObject({ code: 'conflict' });
    await expect(restore(boyan, 9, 3)).rejects.toMatchObject({ code: 'not_found' });
    await expect(restore(daria, 1, 3)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('are shown twenty at a time', async () => {
    const { restore, versions, boyan } = await corrected();
    for (const seen of Array.from({ length: 19 }, (_, index) => index + 3)) {
      await restore(boyan, seen - 2, seen);
    }
    const first = await versions(boyan);
    expect(first.versions.map(({ number }) => number)).toEqual(
      Array.from({ length: 20 }, (_, index) => 22 - index),
    );
    expect(first.next).toBe(3);
    expect((await versions(boyan, { before: '3' })).versions).toHaveLength(2);
  });

  it('leave a place where it is if it was on no map before', async () => {
    const { suggest, decide, restore, open, database, daria, boyan } = await village();
    const at = { latitude: 42.9, longitude: 25.5 };
    await database.admin.query(
      `UPDATE settlement SET status = 'abandoned', latitude = NULL, longitude = NULL
       WHERE id = '12'`,
    );
    await decide(boyan, await suggest(daria, { point: at, history: HISTORY }));
    await restore(boyan, 1, 2);
    expect((await open(daria)).facts).toMatchObject({ point: null, history: null });
    await restore(boyan, 2, 3);
    await database.admin.query(`UPDATE settlement SET status = 'existing' WHERE id = '12'`);
    await restore(boyan, 1, 4);
    expect((await open(daria)).facts).toMatchObject({ point: at, history: null });
  });
});
