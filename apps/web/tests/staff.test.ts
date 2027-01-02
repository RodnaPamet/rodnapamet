import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { describe, expect, it } from 'vitest';
import { connect, ROUTES } from './connect.ts';
import { BOYAN, people, send } from './people.ts';

const OPENING = { purpose: 'help', reason: 'Не може да влезе, писа ни (3F2A-91BC)' } as const;
const wish = { by: 'email', email: BOYAN } as const;

/** Born so many years before today, on the first of January. */
const bornBefore = (years: number) => `${String(new Date().getUTCFullYear() - years)}-01-01`;

it('tells members which rights they have here and now', async () => {
  const { ana, boyan } = await people();
  const rolesOf = async ({ ask }: ReturnType<typeof connect>) => (await ask(api.getProfile)).roles;
  expect(await rolesOf(ana)).toEqual(['admin']);
  expect(await rolesOf(boyan)).toEqual([]);
});

it('the team finds an account, opens it with a reason, and everybody who may sees that', async () => {
  const { ana } = await people();
  const { member } = await ana.ask(api.findMember, { body: wish });
  const id = member?.id ?? '';
  expect(member).toMatchObject({ roles: [], leavesAt: null });

  const opened = await ana.ask(api.openMember, { params: { id }, body: OPENING });
  expect(opened).toMatchObject({ id, email: BOYAN, name: null, age: 'unknown' });

  const { acts } = await ana.ask(api.listActs, { query: { to: id } });
  expect(acts.map(({ action, purpose, reason }) => ({ action, purpose, reason }))).toEqual([
    { action: 'member_opened', ...OPENING },
    { action: 'member_sought', purpose: null, reason: null },
  ]);
});

const LAW = {
  ground: 'law',
  cause: 'report',
  explanation: 'Качи снимки от чужда книга, без авторът ѝ да е съгласен (ЗАПСП, чл. 18).',
} as const;

describe('an account is suspended', () => {
  it('until the team opens it again, and its member reads why', async () => {
    const { ana, boyan } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    const params = { id: member?.id ?? '' };
    await ana.ask(api.suspendMember, { params, body: { ...LAW, days: 1 } });

    const { suspension } = await boyan.ask(api.getProfile);
    expect(suspension).toMatchObject(LAW);
    const { since, until } = suspension ?? { since: '', until: '' };
    expect(Date.parse(until ?? '') - Date.parse(since)).toBe(24 * 60 * 60_000);

    await ana.ask(api.liftSuspension, { params });
    expect(await boyan.ask(api.getProfile)).toMatchObject({ suspension: null });
    await expect(ana.ask(api.liftSuspension, { params })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('only with an explanation, and for a number of days that makes sense', async () => {
    const { ana, boyan } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    for (const body of [
      {},
      { ...LAW },
      { ...LAW, days: 0 },
      { ...LAW, days: 366 },
      { ...LAW, days: 1.5 },
      { ...LAW, days: 1, explanation: 'Защото така.' },
      { ...LAW, days: 1, explanation: `${LAW.explanation} 7523169263` },
      { ...LAW, days: 1, ground: 'taste' },
    ]) {
      const path = `members/${member?.id ?? ''}/suspension`;
      expect((await send(ana, 'POST', path, body)).status).toBe(400);
    }
    expect(await boyan.ask(api.getProfile)).toMatchObject({ suspension: null });
  });
});

describe('a role', () => {
  it('is given and taken, once each', async () => {
    const { ana } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    const params = { id: member?.id ?? '', role: 'trusted' } as const;
    const roles = async () => {
      const found = await ana.ask(api.findMember, { body: wish });
      return found.member?.roles.map(({ role }) => role);
    };
    await ana.ask(api.giveRole, { params });
    await ana.ask(api.giveRole, { params });
    expect(await roles()).toEqual(['trusted']);
    await ana.ask(api.takeRole, { params });
    expect(await roles()).toEqual([]);
    // Boyan has no authenticator app, and the team works only with one.
    const inTheTeam = ana.ask(api.giveRole, { params: { ...params, role: 'moderator' } });
    await expect(inTheTeam).rejects.toMatchObject({ code: 'conflict' });
  });

  it('that needs a settlement, or that nobody knows, is not given here', async () => {
    const { ana } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    for (const role of ['steward', 'owner']) {
      const path = `members/${member?.id ?? ''}/roles/${role}`;
      expect((await send(ana, 'PUT', path)).status).toBe(400);
      expect((await send(ana, 'DELETE', path)).status).toBe(400);
    }
  });
});

describe('an age is corrected', () => {
  const reason = 'Сбърка годината, писа ни';

  it('once the member has told us one, and with a day that can be right', async () => {
    const { ana, boyan } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    const params = { id: member?.id ?? '' };
    const correct = (bornOn: string) =>
      ana.ask(api.correctAge, { params, body: { bornOn, reason } });

    await expect(correct('1950-05-24')).rejects.toMatchObject({ code: 'conflict' });
    await boyan.ask(api.fillInProfile, { body: { name: 'Боян', bornOn: bornBefore(16) } });
    expect((await boyan.ask(api.getProfile)).profile?.grownUpOn).not.toBeNull();

    await expect(correct(bornBefore(10))).rejects.toMatchObject({ code: 'bad_request' });
    await correct('1950-05-24');
    expect((await boyan.ask(api.getProfile)).profile).toEqual({ name: 'Боян', grownUpOn: null });

    const { acts } = await ana.ask(api.listActs, { query: { to: params.id } });
    expect(acts[0]).toMatchObject({ action: 'age_corrected', reason });
    expect(JSON.stringify(acts)).not.toContain('1950');
  });
});

describe('more space for files', () => {
  const reason = 'Читалището качва цялата си сбирка';

  it('is given by an admin, for a number of gigabytes and days that we take', async () => {
    const { ana } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    expect(member?.space).toEqual({ used: 0, gigabytes: 20, until: null });
    const params = { id: member?.id ?? '' };
    const give = (gigabytes: number, days: number | null = null) =>
      ana.ask(api.giveSpace, { params, body: { gigabytes, days, reason } });

    for (const [gigabytes, days] of [
      [19, null],
      [2001, null],
      [20.5, null],
      [300, 0],
      [300, 3651],
    ] as const)
      await expect(give(gigabytes, days)).rejects.toMatchObject({ code: 'bad_request' });
    const space = { used: 0, gigabytes: 300, until: null };
    expect(await give(300)).toEqual({ space });
    expect((await ana.ask(api.findMember, { body: wish })).member?.space).toEqual(space);

    const { acts } = await ana.ask(api.listActs, { query: { to: params.id } });
    expect(acts[1]).toMatchObject({ action: 'space_given', reason });
  });
});

describe('somebody who calls', () => {
  const sought = { ...wish, reason: 'Обади се днес, не иска повече новини' };

  it('has a consent taken back by our team', async () => {
    const { ana, boyan } = await people();
    await boyan.ask(api.fillInProfile, { body: { name: 'Боян', bornOn: '1950-05-24' } });
    const id = randomUUID();
    const news = { id, purpose: 'news', textVersion: 1, language: 'bg' } as const;
    await boyan.ask(api.giveConsent, { body: news });

    const { consents } = await ana.ask(api.findConsents, { body: sought });
    expect(consents).toMatchObject([{ id, purpose: 'news', way: 'tap' }]);
    await ana.ask(api.takeBackForCaller, { params: { id } });
    expect(await boyan.ask(api.listConsents)).toEqual({ consents: [] });
    const unknown = ana.ask(api.takeBackForCaller, { params: { id: randomUUID() } });
    await expect(unknown).rejects.toMatchObject({ code: 'not_found' });
    const { acts } = await ana.ask(api.listActs, { query: {} });
    expect(acts.map(({ action }) => action)).toEqual(
      expect.arrayContaining(['consents_opened', 'consent_taken_back']),
    );
  });

  it('is not looked for without a reason', async () => {
    const { ana } = await people();
    for (const body of [wish, { ...sought, reason: 'x' }, { reason: sought.reason }]) {
      const answer = await send(ana, 'POST', 'consent-searches', body);
      expect(answer.status).toBe(400);
    }
  });
});

describe('nothing is opened', () => {
  it('without a reason', async () => {
    const { ana } = await people();
    const { member } = await ana.ask(api.findMember, { body: wish });
    for (const body of [
      {},
      { purpose: 'help' },
      { reason: OPENING.reason },
      { ...OPENING, reason: 'x' },
    ]) {
      const answer = await send(ana, 'POST', `members/${member?.id ?? ''}/openings`, body);
      expect(answer.status).toBe(400);
      expect(await answer.text()).not.toContain(BOYAN);
    }
    const { acts } = await ana.ask(api.listActs, { query: { to: member?.id } });
    expect(acts.map(({ action }) => action)).toEqual(['member_sought']);
  });

  it('for visitors and for other members', async () => {
    const { boyan } = await people();
    const params = { id: randomUUID() };
    for (const [who, code] of [
      [connect(), 'unauthenticated'],
      [boyan, 'forbidden'],
    ] as const) {
      await expect(who.ask(api.findMember, { body: wish })).rejects.toMatchObject({ code });
      await expect(who.ask(api.openMember, { params, body: OPENING })).rejects.toMatchObject({
        code,
      });
      await expect(who.ask(api.listActs, { query: {} })).rejects.toMatchObject({ code });
      const closed = who.ask(api.suspendMember, { params, body: { ...LAW, days: 1 } });
      await expect(closed).rejects.toMatchObject({ code });
      await expect(who.ask(api.liftSuspension, { params })).rejects.toMatchObject({ code });
      const born = { bornOn: '1950-05-24', reason: OPENING.reason };
      await expect(who.ask(api.correctAge, { params, body: born })).rejects.toMatchObject({ code });
      const much = { gigabytes: 300, days: null, reason: OPENING.reason };
      await expect(who.ask(api.giveSpace, { params, body: much })).rejects.toMatchObject({ code });
      const sought = { ...wish, reason: OPENING.reason };
      await expect(who.ask(api.findConsents, { body: sought })).rejects.toMatchObject({ code });
      await expect(who.ask(api.takeBackForCaller, { params })).rejects.toMatchObject({ code });
      const role = { params: { ...params, role: 'trusted' } } as const;
      await expect(who.ask(api.giveRole, role)).rejects.toMatchObject({ code });
      await expect(who.ask(api.takeRole, role)).rejects.toMatchObject({ code });
    }
  });
});

it('no answer to the team signs anybody in as somebody else', async () => {
  const { ana, boyan } = await people();
  const before = await ana.ask(api.getAccount);
  const { member } = await ana.ask(api.findMember, { body: wish });
  expect(ana.last()?.headers.getSetCookie()).toEqual([]);
  await ana.ask(api.openMember, { params: { id: member?.id ?? '' }, body: OPENING });
  expect(ana.last()?.headers.getSetCookie()).toEqual([]);
  await ana.ask(api.findConsents, { body: { ...wish, reason: OPENING.reason } });
  expect(ana.last()?.headers.getSetCookie()).toEqual([]);
  expect(await ana.ask(api.getAccount)).toEqual(before);
  expect((await boyan.ask(api.listSessions)).sessions).toHaveLength(1);
  // Whoever adds an address for the team names it here, and looks at what it answers.
  expect(
    ROUTES.map(({ address }) => address).filter((address) => address.includes('/staff/')),
  ).toEqual([
    '/api/v1/staff/acts',
    '/api/v1/staff/consent-searches',
    '/api/v1/staff/consents/{id}',
    '/api/v1/staff/data-requests/{id}/answer',
    '/api/v1/staff/data-requests/{id}/copies',
    '/api/v1/staff/data-requests/{id}/deaths',
    '/api/v1/staff/data-requests/{id}/extension',
    '/api/v1/staff/data-requests/{id}/openings',
    '/api/v1/staff/data-requests',
    '/api/v1/staff/deaths/{id}/confirmation',
    '/api/v1/staff/deaths/{id}/openings',
    '/api/v1/staff/deaths',
    '/api/v1/staff/member-searches',
    '/api/v1/staff/members/{id}/age-corrections',
    '/api/v1/staff/members/{id}/openings',
    '/api/v1/staff/members/{id}/recoveries',
    '/api/v1/staff/members/{id}/roles/{role}',
    '/api/v1/staff/members/{id}/space-changes',
    '/api/v1/staff/members/{id}/stewardships/{settlement}',
    '/api/v1/staff/members/{id}/suspension',
    '/api/v1/staff/missing-places/{id}/decision',
    '/api/v1/staff/missing-places',
    '/api/v1/staff/recognitions/{id}/decision',
    '/api/v1/staff/recognitions/{id}/openings',
    '/api/v1/staff/recognitions',
    '/api/v1/staff/recoveries/{id}/approval',
    '/api/v1/staff/recoveries/{id}/end',
    '/api/v1/staff/recoveries/{id}',
    '/api/v1/staff/recoveries',
    '/api/v1/staff/reports/{id}/answer',
    '/api/v1/staff/reports/{id}/openings',
    '/api/v1/staff/reports',
    '/api/v1/staff/reviews/{id}/covers',
    '/api/v1/staff/reviews/{id}/decision',
    '/api/v1/staff/reviews/{id}/files/{file}/pages/{page}',
    '/api/v1/staff/reviews/{id}/files/{file}/views/{name}',
    '/api/v1/staff/reviews/{id}',
    '/api/v1/staff/reviews/{id}/taking',
    '/api/v1/staff/reviews',
    '/api/v1/staff/seals',
    '/api/v1/staff/steward-applications/{id}/decision',
    '/api/v1/staff/steward-applications',
    '/api/v1/staff/takedowns',
  ]);
});
