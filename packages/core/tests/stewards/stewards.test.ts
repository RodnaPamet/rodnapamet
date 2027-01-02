import { randomUUID } from 'node:crypto';
import type { StewardWish } from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import {
  decideCorrection,
  listCorrections,
  openPage,
  suggestCorrection,
} from '../../src/corrections/index.ts';
import {
  applyForStewardship,
  decideApplication,
  dismissSteward,
  hideName,
  listApplications,
  listOwnStewardships,
  stepDown,
} from '../../src/stewards/index.ts';
import { whoLooksAfter } from '../../src/places.ts';
import { team } from '../console/tools.ts';
import { happened } from '../notifications/happened.ts';
import { makeSteward, WISH } from './tools.ts';

const [TRYAVNA, BELITSA, LEFT, MONASTERY, MERGED] = ['11', '12', '13', '14', '15'];
const DONKA = 'Донка Примерова, учителка';
const REASON = 'Там вече има двама пазители.';

/** Our team with Ana, an admin, and Iva, a moderator, and Boyan, who loves a village. */
async function village() {
  const all = await team();
  const { tools, database, clock } = all;
  await plantAreas(database);
  await plantNames(database);
  type Somebody = typeof all.ana;

  const waiting = async (who: Somebody, wish: Parameters<typeof listApplications>[1] = {}) =>
    listApplications(await who.now(), wish, tools);
  const own = async (who: Somebody) => {
    const { member, standing } = await who.now();
    return listOwnStewardships(member, standing, tools);
  };
  /** Asks for a settlement, and answers with the number of what was asked. */
  const apply = async (who: Somebody, settlement: string, wish: Partial<StewardWish> = {}) => {
    clock.advance(1);
    await applyForStewardship((await who.now()).member, settlement, { ...WISH, ...wish }, tools);
    return String((await own(who)).applications[0]?.id);
  };
  const decide = async (who: Somebody, id: string, reason?: string) =>
    decideApplication(
      await who.now(),
      id,
      reason === undefined ? { decision: 'accept' } : { decision: 'decline', reason },
      tools,
    );
  const dismiss = async (who: Somebody, memberId: string, settlement: string) =>
    dismissSteward(await who.now(), { memberId, settlement }, tools);
  const names = async () => {
    const { rows } = await database.admin.query<{ name: string }>(
      `SELECT shown_as AS name FROM role_grant WHERE shown_as IS NOT NULL
       UNION ALL SELECT shown_as FROM steward_application WHERE shown_as IS NOT NULL`,
    );
    return rows.map(({ name }) => name);
  };
  return { ...all, waiting, own, apply, decide, dismiss, names };
}

describe('a member', () => {
  it('asks to look after a village, and reads what became of it', async () => {
    const { boyan, iva, apply, own, decide, clock } = await village();
    expect(await own(boyan)).toEqual({ mayApply: true, stewardships: [], applications: [] });
    const id = await apply(boyan, BELITSA, { shownAs: DONKA });
    const place = { id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' };
    const sentAt = clock.now().toISOString();
    const asked = { id, place, sentAt, state: 'waiting', decidedAt: null, reason: null };
    expect(await own(boyan)).toEqual({ mayApply: true, stewardships: [], applications: [asked] });
    expect(await own(iva)).toEqual({ mayApply: true, stewardships: [], applications: [] });

    clock.advance(1000);
    await decide(iva, id);
    const since = clock.now().toISOString();
    expect(await own(boyan)).toEqual({
      mayApply: true,
      stewardships: [{ id: expect.any(String) as string, place, since, shownAs: DONKA }],
      applications: [{ ...asked, state: 'accepted', decidedAt: since }],
    });
  });

  it('asks only for places that have a page', async () => {
    const { boyan, apply } = await village();
    for (const settlement of [MERGED, '999']) {
      await expect(apply(boyan, settlement)).rejects.toMatchObject({ code: 'not_found' });
    }
    expect(await apply(boyan, LEFT)).toBeTruthy();
  });

  it('asks for a place once at a time, and for no more than three', async () => {
    const { boyan, iva, apply, decide } = await village();
    const first = await apply(boyan, BELITSA);
    await expect(apply(boyan, BELITSA)).rejects.toMatchObject({ code: 'conflict' });
    await apply(boyan, TRYAVNA);
    await apply(boyan, LEFT);
    await expect(apply(boyan, MONASTERY)).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(apply(boyan, BELITSA)).rejects.toMatchObject({ code: 'conflict' });

    await decide(iva, first, REASON);
    expect(await apply(boyan, BELITSA)).not.toBe(first);
  });

  it('sees who looks after a place only as far as the stewards want it', async () => {
    const { database, ana, iva, boyan, apply, decide, clock } = await village();
    const seen = async (settlement = BELITSA) => whoLooksAfter(database, settlement, clock.now());
    const first = await apply(boyan, BELITSA, { shownAs: DONKA });
    expect(await seen()).toEqual([]);
    await decide(iva, first);
    expect(await seen()).toEqual([DONKA]);
    expect(await seen(TRYAVNA)).toEqual([]);
    clock.advance(1000);
    await decide(ana, await apply(iva, BELITSA));
    expect(await seen()).toEqual([DONKA, null]);
  });

  it('may ask once they are grown up', async () => {
    const { boyan, own, database } = await village();
    const grownUpOn = async (day: string) => {
      await database.admin.query('UPDATE profile SET grown_up_on = $1 WHERE member_id = $2', [
        day,
        boyan.id,
      ]);
    };
    await grownUpOn('2099-01-01');
    expect(await own(boyan)).toMatchObject({ mayApply: false });
    await grownUpOn('1980-01-01');
    expect(await own(boyan)).toMatchObject({ mayApply: true });
  });

  it('does not ask for what they look after already', async () => {
    const { boyan, iva, apply, decide } = await village();
    await decide(iva, await apply(boyan, BELITSA));
    await expect(apply(boyan, BELITSA)).rejects.toMatchObject({ code: 'conflict' });
    expect(await apply(boyan, TRYAVNA)).toBeTruthy();
  });
});

describe('our team', () => {
  it('reads who asks, those who wait the longest first', async () => {
    const { boyan, iva, ana, apply, waiting, decide } = await village();
    const first = await apply(boyan, BELITSA, { shownAs: DONKA });
    const second = await apply(iva, BELITSA);
    const { applications, next } = await waiting(iva);
    expect(next).toBe(null);
    expect(applications).toMatchObject([
      { id: first, member: boyan.id, isYours: false, shownAs: DONKA, why: WISH.why, stewards: 0 },
      { id: second, member: iva.id, isYours: true, shownAs: null, stewards: 0 },
    ]);
    await decide(ana, first);
    expect((await waiting(ana)).applications).toMatchObject([{ id: second, stewards: 1 }]);
  });

  it('turns the pages of a long list', async () => {
    const { boyan, iva, database, waiting, apply } = await village();
    const last = await apply(iva, BELITSA);
    await database.admin.query('ALTER TABLE steward_application DISABLE TRIGGER ALL');
    await database.admin.query(
      `INSERT INTO steward_application (id, member_id, settlement, why, sent_at)
       SELECT gen_random_uuid(), gen_random_uuid(), '11', $1, timestamptz '2027-01-01' + n * interval '1 hour'
       FROM generate_series(1, 20) AS n`,
      [WISH.why],
    );
    const page = await waiting(iva);
    expect(page.applications).toHaveLength(20);
    expect(page.next).toBe(page.applications.at(-1)?.id);
    const rest = await waiting(iva, { after: page.next ?? '' });
    expect(rest).toMatchObject({ applications: [{ id: last }], next: null });
    await expect(waiting(boyan)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('says no with a reason, and then nobody becomes a steward', async () => {
    const { boyan, iva, apply, decide, own, names, database } = await village();
    const id = await apply(boyan, BELITSA, { shownAs: DONKA });
    await decide(iva, id, REASON);
    expect(await own(boyan)).toMatchObject({
      stewardships: [],
      applications: [{ id, state: 'declined', reason: REASON }],
    });
    expect((await boyan.now()).standing.stewardOf).toEqual([]);
    expect(await names()).toEqual([]);
    expect(await happened(database)).toEqual([`steward_declined ${boyan.id} ${BELITSA}`]);
  });

  it('decides once', async () => {
    const { boyan, iva, ana, apply, decide } = await village();
    const id = await apply(boyan, BELITSA);
    await decide(iva, id, REASON);
    await expect(decide(ana, id)).rejects.toMatchObject({ code: 'conflict' });
    await expect(decide(ana, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    const other = await apply(boyan, TRYAVNA);
    const both = await Promise.allSettled([decide(iva, other), decide(ana, other, REASON)]);
    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
  });

  it('decides nothing about itself, and nobody else decides', async () => {
    const { boyan, iva, ana, apply, decide, dismiss } = await village();
    const id = await apply(iva, BELITSA);
    await expect(decide(iva, id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(decide(boyan, id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(decide(boyan, randomUUID())).rejects.toMatchObject({ code: 'forbidden' });
    await decide(ana, id);
    for (const who of [iva, boyan]) {
      await expect(dismiss(who, iva.id, BELITSA)).rejects.toMatchObject({ code: 'forbidden' });
    }
  });

  it('gives nobody a place that has no page of its own any more', async () => {
    const { boyan, iva, database, apply, decide, own } = await village();
    const id = await apply(boyan, BELITSA);
    await database.admin.query(
      `UPDATE settlement SET status = 'merged', merged_into = '11' WHERE id = '12'`,
    );
    await expect(decide(iva, id)).rejects.toMatchObject({ code: 'not_found' });
    expect((await own(boyan)).applications).toMatchObject([{ id, state: 'waiting' }]);
    await decide(iva, id, REASON);
    expect((await own(boyan)).applications).toMatchObject([{ id, state: 'declined' }]);
  });

  it('sees by name what a member looks after', async () => {
    const { boyan, iva, find, tools } = await village();
    await makeSteward(await iva.now(), (await boyan.now()).member, BELITSA, tools);
    expect(await find(iva, { by: 'id', id: boyan.id })).toMatchObject({
      roles: [{ role: 'steward', settlement: BELITSA, settlementName: 'Белица' }],
    });
    expect(await find(iva, { by: 'id', id: iva.id })).toMatchObject({
      roles: [{ role: 'moderator', settlement: null, settlementName: null }],
    });
  });

  it('takes a settlement from its steward, who hears of it', async () => {
    const { boyan, iva, tools, dismiss, notices, own, names, clock } = await village();
    const { member } = await boyan.now();
    for (const place of [BELITSA, TRYAVNA]) {
      await makeSteward(await iva.now(), member, place, tools, { shownAs: DONKA });
    }
    expect(await names()).toEqual([DONKA, DONKA]);
    await notices();
    clock.advance(1);
    await dismiss(iva, boyan.id, BELITSA);
    expect((await boyan.now()).standing.stewardOf).toEqual([TRYAVNA]);
    expect((await own(boyan)).stewardships).toMatchObject([{ place: { id: TRYAVNA } }]);
    expect(await names()).toEqual([DONKA]);
    expect((await notices()).letters).toHaveLength(1);
    await expect(dismiss(iva, boyan.id, BELITSA)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is written down with what it decided', async () => {
    const { boyan, iva, ana, apply, decide, dismiss, record } = await village();
    await decide(iva, await apply(boyan, BELITSA), REASON);
    await decide(iva, await apply(boyan, TRYAVNA));
    await dismiss(iva, boyan.id, TRYAVNA);
    const { acts } = await record(ana);
    const about = { by: { id: iva.id }, to: boyan.id };
    expect(acts.slice(0, 3)).toMatchObject([
      { ...about, action: 'role_taken', settlement: { id: TRYAVNA }, reason: 'steward' },
      { ...about, action: 'role_given', settlement: { id: TRYAVNA }, reason: 'steward' },
      { ...about, action: 'steward_declined', settlement: { id: BELITSA }, reason: null },
    ]);
  });
});

describe('a steward', () => {
  /** What Iva would like to see on the pages of two neighbouring settlements. */
  async function suggestions(all: Awaited<ReturnType<typeof village>>) {
    const { iva, tools } = all;
    for (const settlement of [BELITSA, TRYAVNA]) {
      const who = await iva.now();
      const { version, facts } = await openPage(who, settlement, tools);
      const history = { text: 'Основано от преселници през Балкана.', source: 'Летописна книга' };
      const wish = { version, facts: { ...facts, history }, source: 'Летописна книга, 1882 г.' };
      await suggestCorrection(who.member, settlement, wish, tools);
    }
    const { corrections } = await listCorrections(await iva.now(), {}, tools);
    const about = (id: string) => corrections.find(({ place }) => place.id === id)?.id ?? '';
    return { home: about(BELITSA), next: about(TRYAVNA) };
  }

  it('decides about their own village and not about the neighbouring town', async () => {
    const all = await village();
    const { boyan, iva, tools, apply, decide } = all;
    const { home, next } = await suggestions(all);
    const accept = async (id: string) =>
      decideCorrection(await boyan.now(), id, { decision: 'accept' }, tools);
    await decide(iva, await apply(boyan, BELITSA));
    expect(await listCorrections(await boyan.now(), {}, tools)).toMatchObject({
      corrections: [{ id: home, member: null }],
    });
    // The same answer as for a correction that never was.
    const refused = await accept(next).catch((error: unknown) => error);
    expect(refused).toEqual(await accept(randomUUID()).catch((error: unknown) => error));
    await accept(home);
    expect((await openPage(await iva.now(), BELITSA, tools)).facts.history).not.toBe(null);
    expect((await openPage(await iva.now(), TRYAVNA, tools)).facts.history).toBe(null);
  });

  it('takes their name off the page and stays its steward', async () => {
    const { boyan, iva, tools, own, names } = await village();
    const { member } = await boyan.now();
    await makeSteward(await iva.now(), member, BELITSA, tools, { shownAs: DONKA });
    const id = (await own(boyan)).stewardships[0]?.id ?? '';
    const ofAnother = hideName((await iva.now()).member, id, tools);
    await expect(ofAnother).rejects.toMatchObject({ code: 'not_found' });
    await hideName(member, id, tools);
    expect(await names()).toEqual([]);
    expect((await own(boyan)).stewardships).toMatchObject([{ id, shownAs: null }]);
    expect((await boyan.now()).standing.stewardOf).toEqual([BELITSA]);
  });

  it('steps down whenever they like', async () => {
    const { boyan, iva, ana, tools, own, names, clock, record } = await village();
    const { member } = await boyan.now();
    await makeSteward(await iva.now(), member, BELITSA, tools, { shownAs: DONKA });
    const id = (await own(boyan)).stewardships[0]?.id ?? '';
    clock.advance(1);
    const ofAnother = stepDown((await iva.now()).member, id, tools);
    await expect(ofAnother).rejects.toMatchObject({ code: 'not_found' });
    await stepDown(member, id, tools);
    expect((await boyan.now()).standing.roles).toEqual([]);
    expect((await own(boyan)).stewardships).toEqual([]);
    expect(await names()).toEqual([]);
    expect((await record(ana)).acts[0]).toMatchObject({
      ...{ action: 'steward_left', to: null },
      ...{ by: { id: boyan.id }, settlement: { id: BELITSA } },
    });
    await expect(stepDown(member, id, tools)).rejects.toMatchObject({ code: 'not_found' });
    await expect(hideName(member, id, tools)).rejects.toMatchObject({ code: 'not_found' });
  });
});
