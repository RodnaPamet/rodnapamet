import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { answerProof } from '@rodnapamet/core/accounts/letters';
import { makeAdmin } from '@rodnapamet/core/staff';
import { memoryPost, shownByApp } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bring, connect, ROUTES, useDatabase } from './connect.ts';

const LINK_SECRET = 'only for this test, and long enough for it';
const [ANA, BOYAN] = ['ana@example.org', 'boyan@example.org'];
const PASSWORD = 'три синджира роби';
const OPENING = { purpose: 'help', reason: 'Не може да влезе, писа ни (3F2A-91BC)' } as const;

const clock = { now: () => new Date() };
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  vi.stubEnv(
    'SECOND_STEP_KEYS',
    'for apps, and only for this test, and long enough'.replaceAll(' ', '-'),
  );
  database = await testDatabase();
  useDatabase(database);
});

async function join(email: string) {
  const caller = connect();
  const id = randomUUID();
  await caller.ask(api.signUp, { body: { id, email, password: PASSWORD, language: 'bg' } });
  const post = memoryPost();
  const siteUrl = 'https://example.test';
  const teamMailbox = 'team@example.org';
  await answerProof(id, { database, clock, linkSecret: LINK_SECRET, siteUrl, teamMailbox, post });
  const token = /#(?<token>[\w-]{64})/u.exec(post.letters[0]?.text ?? '')?.groups?.['token'] ?? '';
  await caller.ask(api.confirmSignUp, { body: { token, password: PASSWORD } });
  return caller;
}

/** Ana, who is an admin, and Boyan, who has an ordinary account. */
async function people() {
  const [ana, boyan] = [await join(ANA), await join(BOYAN)];
  await ana.ask(api.fillInProfile, { body: { name: 'Ана Примерова', bornOn: '1980-05-24' } });
  const { key } = await ana.ask(api.addAuthenticator);
  await ana.ask(api.confirmAuthenticator, { body: { code: shownByApp(key, new Date()) } });
  await makeAdmin(ANA, { database, clock });
  return { ana, boyan };
}

const wish = { by: 'email', email: BOYAN } as const;

it('tells members which rights they have here and now', async () => {
  const { ana, boyan } = await people();
  const rolesOf = async ({ ask }: ReturnType<typeof connect>) => (await ask(api.getProfile)).roles;
  expect(await rolesOf(ana)).toEqual(['admin']);
  expect(await rolesOf(boyan)).toEqual([]);
});

/** Asks the way somebody would who writes their own requests: our own caller refuses such a body. */
const send = (who: ReturnType<typeof connect>, method: string, path: string, body?: object) =>
  bring(
    new Request(`https://example.test/api/v1/staff/${path}`, {
      method,
      headers: { cookie: who.cookies(), 'content-type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    }),
  );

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
  expect(await ana.ask(api.getAccount)).toEqual(before);
  expect((await boyan.ask(api.listSessions)).sessions).toHaveLength(1);
  // Whoever adds an address for the team names it here, and looks at what it answers.
  expect(
    ROUTES.map(({ address }) => address).filter((address) => address.includes('/staff/')),
  ).toEqual([
    '/api/v1/staff/acts',
    '/api/v1/staff/member-searches',
    '/api/v1/staff/members/{id}/openings',
    '/api/v1/staff/members/{id}/roles/{role}',
    '/api/v1/staff/members/{id}/suspension',
  ]);
});
