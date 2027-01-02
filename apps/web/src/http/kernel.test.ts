import {
  aboutPerson,
  defineContract,
  nextPage,
  wayToFile,
  Refusal,
  solveTask,
  TASK_ANSWER,
  type ErrorBody,
} from '@rodnapamet/contracts';
import type { NewSession, Recognised } from '@rodnapamet/core/accounts';
import type { LogRecord } from '@rodnapamet/core/log';
import { VISITOR, type Member, type Viewer } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { EVERYONE, MEMBERS, WATCHERS, whoMay } from './access.ts';
import { createKernel, type Browser, type Ledger } from './kernel.ts';
import { perDay, perHour, perMinute } from './rate-limit.ts';

const ANA: Member = { kind: 'member', id: '0193f3a5-0000-7000-8000-000000000001' };
const HER_SESSION: Recognised = {
  member: ANA,
  session: '0193f3a5-0000-7000-8000-000000000002',
  standing: { age: 'grown', suspended: false, roles: [], stewardOf: [] },
};
const NEW_SESSION: NewSession = { token: 'T'.repeat(43), endsAt: new Date('2027-03-01T08:00Z') };

let signedIn: Recognised | undefined;
let records: LogRecord[];
let ledger: { [K in keyof Ledger]: ReturnType<typeof vi.fn<Ledger[K]>> };

/** Why nobody may enter. */
let reason: 'unauthenticated' | 'unavailable' | undefined;
let callerHeader: string | undefined;

const defineRoute = createKernel({
  turnsAway: () => reason,
  callerHeader: () => callerHeader,
  whoAsks: () => Promise.resolve(signedIn),
  ledger: () => ledger,
  secret: () => 'secret of the test',
  log: (record) => records.push(record),
});

beforeEach(() => {
  signedIn = undefined;
  reason = undefined;
  callerHeader = undefined;
  records = [];
  work.mockClear();
  ledger = {
    count: vi.fn(() =>
      Promise.resolve({ requests: 1, startsAgain: new Date(Date.now() + 30_000) }),
    ),
    begin: vi.fn(() => Promise.resolve({ state: 'new' as const })),
    finish: vi.fn(() => Promise.resolve()),
    abandon: vi.fn(() => Promise.resolve()),
  };
});

const renameVillage = defineContract({
  method: 'PUT',
  path: '/api/v1/villages/{id}',
  summary: 'Give a village another name',
  params: z.object({ id: z.coerce.number() }),
  query: z.object({ notify: z.stringbool().default(false) }),
  body: z.object({ name: z.string().min(2), region: z.object({ slug: z.string() }).optional() }),
  response: z.object({ id: z.number(), name: z.string() }),
});

const work = vi.fn((question: { params: { id: number }; body: { name: string } }) => ({
  id: question.params.id,
  name: question.body.name,
}));
const rename = defineRoute({
  contract: renameVillage,
  access: EVERYONE,
  rateLimit: perMinute(5),
  handler: work,
});

interface Sent {
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
  readonly query?: string;
  readonly id?: string;
}

async function send(route: typeof rename, { body, headers, query = '', id = '7' }: Sent = {}) {
  const request = new Request(`https://example.test/api/v1/villages/${id}${query}`, {
    method: route.contract.method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const response = await route(request, { params: Promise.resolve({ id }) });
  return { response, status: response.status, body: (await response.json()) as unknown };
}

const refusalOf = ({ body }: { body: unknown }) => (body as ErrorBody).error;

describe('a request that is right', () => {
  it('reaches the handler checked and converted', async () => {
    const answer = await send(rename, { body: { name: 'Бов' }, query: '?notify=true' });
    expect(answer).toMatchObject({ status: 200, body: { id: 7, name: 'Бов' } });
    expect(work).toHaveBeenCalledWith({
      params: { id: 7 },
      query: { notify: true },
      body: { name: 'Бов' },
      viewer: VISITOR,
      session: undefined,
      browser: expect.objectContaining({ name: '' }) as object,
      requestId: answer.response.headers.get('x-request-id'),
    });
  });

  it('is written down without what was asked', async () => {
    const { response } = await send(rename, { body: { name: 'Бов' } });
    expect(records).toEqual([
      {
        requestId: response.headers.get('x-request-id'),
        route: 'PUT /api/v1/villages/{id}',
        status: 200,
        milliseconds: expect.any(Number) as number,
      },
    ]);
    expect(response.headers.get('server-timing')).toMatch(/^total;dur=\d+$/u);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('may be kept by the browser if the same goes for everybody, unless it is a refusal', async () => {
    const route = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perHour(5),
      keepFor: 600,
      handler: ({ body }) => ({ id: 1, name: body.name }),
    });
    const kept = async (name: string) => {
      const { response } = await send(route, { body: { name } });
      return [response.status, response.headers.get('cache-control')];
    };
    expect(await kept('Бов')).toEqual([200, 'private, max-age=600']);
    expect(await kept('')).toEqual([400, 'no-store']);
  });

  it('gets only what the contract names, with its status', async () => {
    const route = defineRoute({
      contract: { ...renameVillage, status: 201 },
      access: EVERYONE,
      rateLimit: perHour(5),
      handler: () => ({ id: 1, name: 'Бов', editorEmail: 'ana@example.invalid' }),
    });
    const answer = await send(route, { body: { name: 'Бов' } });
    expect(answer).toMatchObject({ status: 201 });
    expect(answer.body).toEqual({ id: 1, name: 'Бов' });
  });
});

describe('a site behind a password', () => {
  beforeEach(() => {
    reason = 'unauthenticated';
  });

  it.each([
    ['a test site', 'unauthenticated', 401],
    ['a closed site', 'unavailable', 503],
  ] as const)('does no work for whoever does not have it, on %s', async (_, why, status) => {
    reason = why;
    const answer = await send(rename, { body: { name: 'Бов' } });
    expect(answer.status).toBe(status);
    expect(ledger.count).not.toHaveBeenCalled();
    expect(work).not.toHaveBeenCalled();
  });

  it('still answers the machines that watch over it', async () => {
    const watched = defineRoute({
      contract: renameVillage,
      access: WATCHERS,
      rateLimit: perMinute(5),
      handler: work,
    });
    expect(await send(watched, { body: { name: 'Бов' } })).toMatchObject({ status: 200 });
  });
});

describe('a request that is wrong', () => {
  it('hears which fields to correct, and not what stood in them', async () => {
    const body = { name: 'Б', region: { slug: 5 } };
    const answer = await send(rename, { id: 'seven', query: '?notify=maybe', body });
    expect(answer.status).toBe(400);
    expect(refusalOf(answer)).toEqual({
      code: 'bad_request',
      message: 'The request does not match its contract.',
      requestId: answer.response.headers.get('x-request-id'),
      fields: ['params.id', 'query.notify', 'body.name', 'body.region.slug'],
    });
    expect(work).not.toHaveBeenCalled();
    expect(records).toMatchObject([{ status: 400, refusal: 'bad_request' }]);
  });

  it.each<[string, Sent, number]>([
    ['is not JSON', { body: '{"name":' }, 400],
    ['is not text at all', { headers: { 'content-type': 'image/png' }, body: 'x' }, 400],
    ['comes from a form', { headers: { 'content-type': 'text/plain' }, body: '{}' }, 400],
    ['has no body', {}, 400],
    ['is too large', { body: { name: 'а'.repeat(60_000) } }, 413],
  ])('is refused when it %s', async (_, sent, status) => {
    expect((await send(rename, sent)).status).toBe(status);
    expect(work).not.toHaveBeenCalled();
  });

  it('may be as large as the declaration allows', async () => {
    const route = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perMinute(5),
      maxBytes: 20,
      handler: work,
    });
    expect((await send(route, { body: { name: 'Bov' } })).status).toBe(200);
    expect((await send(route, { body: { name: 'Bov by the river' } })).status).toBe(413);
  });
});

describe('a page of another site', () => {
  const from = (site: string) => ({
    body: { name: 'Бов' },
    headers: { 'sec-fetch-site': site },
  });

  it.each(['cross-site', 'same-site'])('can not write (%s)', async (site) => {
    signedIn = HER_SESSION;
    expect((await send(rename, from(site))).status).toBe(403);
    expect(ledger.count).not.toHaveBeenCalled();
    expect(work).not.toHaveBeenCalled();
  });

  it('may read, because its browser keeps the answer from it', async () => {
    const list = defineRoute({
      contract: defineContract({
        method: 'GET',
        path: '/api/v1/villages',
        summary: 'All villages',
        response: z.object({}),
      }),
      access: EVERYONE,
      rateLimit: perMinute(5),
      handler: () => ({}),
    });
    const { headers } = from('cross-site');
    const answer = await list(new Request('https://example.test/api/v1/villages', { headers }));
    expect(answer.status).toBe(200);
  });

  it('is not one of ours', async () => {
    expect((await send(rename, from('same-origin'))).status).toBe(200);
  });
});

describe('a form that another site sends here', () => {
  interface Question {
    viewer: Viewer;
    session: string | undefined;
    body: { village: string };
  }
  const comeBack = vi.fn<(question: Question) => { address: string }>(() => ({
    address: '/oblast/sofia#come',
  }));
  const arrival = defineRoute({
    contract: defineContract({
      method: 'POST',
      path: '/api/v1/arrivals',
      summary: 'Where a map of somebody else leads',
      body: z.object({ village: z.string() }),
      response: nextPage,
      isFromElsewhere: true,
      status: 303,
    }),
    access: EVERYONE,
    rateLimit: perMinute(5),
    handler: comeBack,
  });
  const arrive = (body: string, headers: Record<string, string> = {}) =>
    arrival(
      new Request('https://example.test/api/v1/arrivals', {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'sec-fetch-site': 'cross-site',
          ...headers,
        },
        body,
      }),
    );

  beforeEach(() => {
    comeBack.mockClear();
  });

  it('leads on to a page of ours', async () => {
    const answer = await arrive('village=%D0%91%D0%BE%D0%B2&more=1');
    expect([answer.status, answer.headers.get('location')]).toEqual([303, '/oblast/sofia#come']);
    expect(comeBack.mock.calls[0]?.[0].body).toEqual({ village: 'Бов' });
  });

  it('leads whoever asks for a file to the storage, and lets the browser remember the way', async () => {
    const address = 'https://files.invalid/copies/1/small?signature=1';
    const show = defineRoute({
      contract: defineContract({
        method: 'GET',
        path: '/api/v1/pictures',
        summary: 'Leads to a picture',
        response: wayToFile,
        status: 307,
      }),
      access: EVERYONE,
      rateLimit: perMinute(5),
      keepFor: 240,
      handler: () => ({ address, until: '2026-12-31T12:00:00.000Z' }),
    });

    const answer = await show(new Request('https://example.test/api/v1/pictures'));

    expect([answer.status, answer.headers.get('location')]).toEqual([307, address]);
    expect(answer.headers.get('cache-control')).toBe('private, max-age=240');
  });

  it('lets the pages of other sites read what is for them, with the name of its kind', async () => {
    const lend = (isForOtherSites?: true) =>
      defineRoute({
        contract: defineContract({
          method: 'GET',
          path: '/api/v1/calendar',
          summary: 'Gives the calendar',
          query: z.object({ year: z.string() }),
          type: 'application/calendar+json',
          response: z.object({ days: z.number() }),
        }),
        access: EVERYONE,
        rateLimit: perMinute(5),
        ...(isForOtherSites && { isForOtherSites }),
        handler: () => ({ days: 365 }),
      });
    const headers = async (route: ReturnType<typeof lend>, query: string) => {
      const answer = await route(new Request(`https://example.test/api/v1/calendar${query}`));
      return ['content-type', 'access-control-allow-origin'].map((name) =>
        answer.headers.get(name),
      );
    };

    expect(await headers(lend(true), '?year=1899')).toEqual(['application/calendar+json', '*']);
    // Also what is wrong with the question, because else the page learns nothing at all.
    expect(await headers(lend(true), '')).toEqual(['application/json', '*']);
    expect(await headers(lend(), '?year=1899')).toEqual(['application/calendar+json', null]);
  });

  it('does nothing in the name of whoever is signed in here', async () => {
    signedIn = HER_SESSION;
    await arrive('village=1');
    expect(comeBack.mock.calls[0]?.[0]).toMatchObject({ viewer: VISITOR, session: undefined });
  });

  it('can not lead to a page of somebody else', async () => {
    for (const address of ['https://example.org/', '//example.org', '/\\example.org']) {
      comeBack.mockReturnValueOnce({ address });
      const answer = await arrive('village=1');
      expect([answer.status, answer.headers.get('location')]).toEqual([500, null]);
    }
  });

  it('is counted, read and refused like everything else', async () => {
    expect((await arrive('town=1')).status).toBe(400);
    expect((await arrive('{"village":"1"}', { 'content-type': 'application/json' })).status).toBe(
      400,
    );
    expect((await arrive(`village=${'x'.repeat(100_000)}`)).status).toBe(413);
    ledger.count.mockResolvedValue({ requests: 6, startsAgain: new Date() });
    expect((await arrive('village=1')).status).toBe(429);
    reason = 'unauthenticated';
    expect((await arrive('village=1')).status).toBe(401);
    expect(comeBack).not.toHaveBeenCalled();
  });
});

describe('the browser that asks', () => {
  const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
  const routeThat = (handler: (question: { browser: Browser }) => void) =>
    defineRoute({
      contract: { ...renameVillage, response: z.object({}) },
      access: EVERYONE,
      rateLimit: perMinute(5),
      handler: (question) => {
        handler(question);
        return {};
      },
    });
  const ask = async (handler: (question: { browser: Browser }) => void) => {
    const headers = { 'user-agent': firefox };
    const { response } = await send(routeThat(handler), { body: { name: 'Бов' }, headers });
    return response.headers.get('set-cookie');
  };

  it('is known by name', async () => {
    const names: string[] = [];
    expect(await ask(({ browser }) => names.push(browser.name))).toBeNull();
    expect(names).toEqual(['Firefox, Linux']);
  });

  it('can be signed in and out', async () => {
    const signedInWith = await ask(({ browser }) => {
      browser.keep(NEW_SESSION);
    });
    expect(signedInWith).toContain(NEW_SESSION.token);
    const signedOutWith = await ask(({ browser }) => {
      browser.forget();
    });
    expect(signedOutWith).toContain('__Host-session=;');
  });

  it('gets a ticket for a visit elsewhere, and brings it back', async () => {
    const ticket = 'K'.repeat(43);
    const given = await ask(({ browser }) => {
      expect(browser.ticket).toBeUndefined();
      browser.giveTicket(ticket);
    });
    expect(given).toContain(`__Host-ticket=${ticket};`);
    const tickets: (string | undefined)[] = [];
    await send(
      routeThat(({ browser }) => tickets.push(browser.ticket)),
      { body: { name: 'Бов' }, headers: { cookie: `__Host-ticket=${ticket}` } },
    );
    expect(tickets).toEqual([ticket]);
  });

  it('can be signed in and remembered with one answer', async () => {
    const cookies = await ask(({ browser }) => {
      browser.keep(NEW_SESSION);
      browser.remember('ana@example.invalid');
    });
    expect(cookies).toMatch(/^__Host-session=.+, __Host-known=[^;]+;[^,]+$/u);
  });

  it('is not signed in when the request fails', async () => {
    const cookie = await ask(({ browser }) => {
      browser.keep(NEW_SESSION);
      throw new Refusal('not_found');
    });
    expect(cookie).toBeNull();
  });
});

describe('who may ask', () => {
  const handler = vi.fn(({ viewer, session }: { viewer: Member; session: string }) => ({
    id: 1,
    name: `${viewer.id} ${session}`,
  }));
  const members = defineRoute({
    contract: renameVillage,
    access: MEMBERS,
    rateLimit: perMinute(5),
    handler,
  });

  it('is decided before anything is read', async () => {
    const answer = await send(members, { body: '{' });
    expect(answer.status).toBe(401);
    expect(refusalOf(answer).code).toBe('unauthenticated');
    expect(handler).not.toHaveBeenCalled();
  });

  it('is passed on to the handler, with the session', async () => {
    signedIn = HER_SESSION;
    expect((await send(members, { body: { name: 'Бов' } })).body).toEqual({
      id: 1,
      name: `${ANA.id} ${HER_SESSION.session}`,
    });
  });

  it('tells a member that the account is not enough, unless a role allows it', async () => {
    const staff = defineRoute({
      contract: renameVillage,
      access: whoMay('see_audit'),
      rateLimit: perMinute(5),
      handler: ({ standing }) => ({ id: 1, name: standing.roles.join(' ') }),
    });
    const code = async () => refusalOf(await send(staff, { body: { name: 'Бов' } })).code;
    expect(await code()).toBe('unauthenticated');
    signedIn = HER_SESSION;
    expect(await code()).toBe('forbidden');
    signedIn = { ...HER_SESSION, standing: { ...HER_SESSION.standing, roles: ['moderator'] } };
    expect((await send(staff, { body: { name: 'Бов' } })).body).toEqual({
      id: 1,
      name: 'moderator',
    });
  });
});

describe('how often one may ask', () => {
  it('ends with a time to come back', async () => {
    ledger.count.mockResolvedValue({ requests: 6, startsAgain: new Date(Date.now() + 12_300) });
    const answer = await send(rename, { body: { name: 'Бов' } });
    expect(answer.status).toBe(429);
    expect(answer.response.headers.get('retry-after')).toMatch(/^1[23]$/u);
    expect(work).not.toHaveBeenCalled();
  });

  it('never says "zero seconds"', async () => {
    ledger.count.mockResolvedValue({ requests: 6, startsAgain: new Date(0) });
    const { response } = await send(rename, { body: { name: 'Бов' } });
    expect(response.headers.get('retry-after')).toBe('1');
  });

  it('is counted for each address of the network and each member, under names that tell nothing', async () => {
    const from = (address: string) => ({ headers: { 'x-forwarded-for': address } });
    await send(rename, from('192.0.2.1'));
    await send(rename, from('198.51.100.9, 192.0.2.1'));
    await send(rename, from('192.0.2.2'));
    await send(rename);
    signedIn = HER_SESSION;
    await send(rename, from('192.0.2.1'));
    const buckets = ledger.count.mock.calls.map(([bucket]) => bucket);
    expect(buckets[1]).toBe(buckets[0]);
    expect(new Set(buckets).size).toBe(4);
    for (const bucket of buckets) expect(bucket).toMatch(/^[0-9a-f]{64}$/u);
    expect(ledger.count.mock.calls[0]?.[1]).toBe(60);
  });

  it('goes by what the program in front of the site says, if it has a header of its own', async () => {
    const from = (seen: string, told: string) => ({
      headers: { 'x-caller': seen, 'x-forwarded-for': told },
    });
    callerHeader = 'x-caller';
    await send(rename, from('192.0.2.1', '198.51.100.1'));
    await send(rename, from('192.0.2.1', '198.51.100.2'));
    await send(rename, from('192.0.2.2', '198.51.100.2'));
    const [first, second, third] = ledger.count.mock.calls.map(([bucket]) => bucket);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it('has an end for everybody together, to which mistakes do not count', async () => {
    const costly = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perMinute(5),
      rateLimitForAll: { limit: perDay(200) },
      handler: work,
    });
    const from = (address: string, body: unknown) =>
      send(costly, { headers: { 'x-forwarded-for': address }, body });
    await from('192.0.2.1', { name: '?' });
    expect(ledger.count).toHaveBeenCalledOnce();

    await from('192.0.2.1', { name: 'Бов' });
    await from('192.0.2.2', { name: 'Бов' });
    const [, one, all, other, allAgain] = ledger.count.mock.calls;
    expect([one?.[1], all?.[1]]).toEqual([60, 86_400]);
    expect(allAgain).toEqual(all);
    expect(new Set([one?.[0], all?.[0], other?.[0]]).size).toBe(3);

    work.mockClear();
    ledger.count.mockImplementation((_, seconds) =>
      Promise.resolve({ requests: seconds === 60 ? 1 : 201, startsAgain: new Date() }),
    );
    expect((await from('192.0.2.3', { name: 'Бов' })).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
  });

  it('can have an end for each thing that is asked about, from wherever', async () => {
    const careful = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perMinute(5),
      rateLimitFor: { limit: perHour(3), what: ({ body }) => body.name },
      handler: work,
    });
    const from = (address: string, name: string) =>
      send(careful, { headers: { 'x-forwarded-for': address }, body: { name } });
    await from('192.0.2.1', '?');
    expect(ledger.count).toHaveBeenCalledOnce();

    await from('192.0.2.1', 'Бов');
    await from('192.0.2.2', 'Бов');
    await from('192.0.2.2', 'Искрец');
    const [, , about, , again, , other] = ledger.count.mock.calls;
    expect(about?.[1]).toBe(3600);
    expect(again).toEqual(about);
    expect(other?.[0]).not.toBe(about?.[0]);

    work.mockClear();
    ledger.count.mockImplementation((_, seconds) =>
      Promise.resolve({ requests: seconds === 60 ? 1 : 4, startsAgain: new Date() }),
    );
    expect((await from('192.0.2.3', 'Бов')).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
  });

  it('is counted apart in a browser that has signed in with the address', async () => {
    const routeWith = (more: { countsKnownBrowsersApart?: true }) =>
      defineRoute({
        contract: renameVillage,
        access: EVERYONE,
        rateLimit: perMinute(5),
        rateLimitFor: { limit: perHour(3), what: ({ body }) => body.name, ...more },
        handler: ({ params, body, browser }) => {
          browser.remember(body.name);
          return { id: params.id, name: body.name };
        },
      });
    const bucketsOf = async (route: typeof rename) => {
      const { response } = await send(route, { body: { name: 'Бов' } });
      const cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
      await send(route, { body: { name: 'Бов' }, headers: { cookie } });
      await send(route, { body: { name: 'Искрец' }, headers: { cookie } });
      await send(route, { body: { name: 'Искрец' } });
      const buckets = ledger.count.mock.calls.filter(([, seconds]) => seconds === 3600);
      ledger.count.mockClear();
      return buckets.map(([bucket]) => bucket);
    };
    const [stranger, known, other, otherAgain] = await bucketsOf(
      routeWith({ countsKnownBrowsersApart: true }),
    );
    expect(known).not.toBe(stranger);
    expect(otherAgain).toBe(other);
    const [first, second] = await bucketsOf(routeWith({}));
    expect(second).toBe(first);
  });

  it('asks for a task when it was too often, and then goes on', async () => {
    const suspicious = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perMinute(5),
      rateLimitFor: { limit: perHour(3), free: 0, what: ({ body }) => body.name },
      handler: work,
    });
    const asked = await send(suspicious, { body: { name: 'Бов' } });
    expect(asked.status).toBe(428);
    expect(work).not.toHaveBeenCalled();
    const { code, task = { challenge: '', zeros: 0 } } = refusalOf(asked);
    expect(code).toBe('task_required');
    const headers = { [TASK_ANSWER]: await solveTask(task) };
    expect((await send(suspicious, { body: { name: 'Бов' }, headers })).status).toBe(200);
  });

  it('can be left open, with a reason', async () => {
    const open = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: { unlimited: 'Only a test.' },
      handler: work,
    });
    await send(open, { body: { name: 'Бов' } });
    expect(ledger.count).not.toHaveBeenCalled();
  });
});

describe('what goes wrong on our side', () => {
  const broken = (handler: () => never) =>
    defineRoute({ contract: renameVillage, access: EVERYONE, rateLimit: perMinute(5), handler });

  it('is not explained to the caller, and is written down without personal data', async () => {
    const route = broken(() => {
      throw new TypeError('No village for ana@example.invalid', { cause: 'Ана' });
    });
    const answer = await send(route, { body: { name: 'Бов' } });
    expect(answer.status).toBe(500);
    expect(refusalOf(answer).message).toBe('Something broke on our side.');
    expect(records).toMatchObject([
      {
        status: 500,
        refusal: 'internal',
        broken: { name: 'TypeError', cause: { name: 'string' } },
      },
    ]);
    expect(records[0]?.broken?.at[0]).toContain('kernel.test.ts');
    expect(JSON.stringify([answer.body, records])).not.toMatch(/ana@|Ана/u);
  });

  it('includes an answer that breaks the contract', async () => {
    work.mockReturnValueOnce({ id: 1 } as never);
    expect((await send(rename, { body: { name: 'Бов' } })).status).toBe(500);
  });

  it('includes a database that can not count', async () => {
    ledger.count.mockRejectedValue(new Error('down'));
    expect((await send(rename, { body: { name: 'Бов' } })).status).toBe(500);
    expect(records[0]?.broken?.cause?.name).toBe('Error');
    expect(work).not.toHaveBeenCalled();
  });

  it('does not include a refusal by the work itself', async () => {
    const route = broken(() => {
      throw new Refusal('not_found');
    });
    expect((await send(route, { body: { name: 'Бов' } })).status).toBe(404);
    expect(records[0]).not.toHaveProperty('broken');
  });
});

describe('a write with an Idempotency-Key', () => {
  const again = { body: { name: 'Бов' }, headers: { 'idempotency-key': 'key-000001' } };

  beforeEach(() => {
    signedIn = HER_SESSION;
  });

  it('is remembered with its answer', async () => {
    await send(rename, again);
    const [member, key, hash] = ledger.begin.mock.calls[0] ?? [];
    expect([member, key]).toEqual([ANA, 'key-000001']);
    expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    expect(ledger.finish).toHaveBeenCalledWith(ANA, 'key-000001', 200, { id: 7, name: 'Бов' });
  });

  it('gets the same answer again without doing the work', async () => {
    ledger.begin.mockResolvedValue({ state: 'answered', status: 201, body: { id: 9 } });
    expect(await send(rename, again)).toMatchObject({ status: 201, body: { id: 9 } });
    expect(work).not.toHaveBeenCalled();
  });

  it.each(['running', 'different'] as const)('is refused while the first is %s', async (state) => {
    ledger.begin.mockResolvedValue({ state });
    expect((await send(rename, again)).status).toBe(409);
    expect(work).not.toHaveBeenCalled();
  });

  it('can be tried again after a failure', async () => {
    work.mockImplementationOnce(() => {
      throw new Error('broken');
    });
    expect((await send(rename, again)).status).toBe(500);
    expect(ledger.abandon).toHaveBeenCalledWith(ANA, 'key-000001');
    expect(ledger.finish).not.toHaveBeenCalled();
  });

  it('is told apart by what it says', async () => {
    await send(rename, again);
    await send(rename, { ...again, body: { name: 'Искрец' } });
    await send(rename, { ...again, id: '8' });
    expect(new Set(ledger.begin.mock.calls.map(([, , hash]) => hash)).size).toBe(3);
  });

  it('needs a member and a proper key, so that nobody relies on a promise we do not keep', async () => {
    expect((await send(rename, { ...again, headers: { 'idempotency-key': 'x' } })).status).toBe(
      400,
    );
    signedIn = undefined;
    expect((await send(rename, again)).status).toBe(400);
    expect(work).not.toHaveBeenCalled();
  });

  it('is refused where there is a secret, because its answer would be kept', async () => {
    const secret = defineRoute({
      contract: renameVillage,
      access: EVERYONE,
      rateLimit: perMinute(5),
      isSecret: true,
      handler: work,
    });
    const answer = await send(secret, again);
    expect(refusalOf(answer).fields).toEqual(['idempotency-key']);
    expect(ledger.begin).not.toHaveBeenCalled();
    expect((await send(secret, { body: { name: 'Бов' } })).status).toBe(200);
  });

  it('means nothing for a request that only reads', async () => {
    const contract = defineContract({
      method: 'GET',
      path: '/api/v1/villages',
      summary: 'All villages',
      response: z.object({}),
    });
    const list = defineRoute({
      contract,
      access: EVERYONE,
      rateLimit: perMinute(5),
      handler: () => ({}),
    });
    const { headers } = again;
    const response = await list(new Request('https://example.test/api/v1/villages', { headers }));
    expect(response.status).toBe(200);
    expect(ledger.begin).not.toHaveBeenCalled();
  });
});

/** The compiler reads this part. If a line stops being a mistake, the check of the types fails. */
describe('a declaration does not compile', () => {
  const contract = renameVillage;
  const [access, rateLimit, handler] = [EVERYONE, perMinute(1), work];

  it('without an access rule, a rate limit or a contract', () => {
    // @ts-expect-error -- "access" is missing.
    defineRoute({ contract, rateLimit, handler });
    // @ts-expect-error -- "rateLimit" is missing.
    defineRoute({ contract, access, handler });
    // @ts-expect-error -- "contract" is missing.
    defineRoute({ access, rateLimit, handler });
    expect(rateLimit).toEqual({ requests: 1, seconds: 60 });
  });

  it('when it returns a person that did not go through redact()', () => {
    const person = aboutPerson(z.object({ name: z.string() }));
    type ShownPerson = z.input<typeof person>;
    const show = { ...renameVillage, response: z.object({ person }) };
    // @ts-expect-error -- A plain object is not "Shown".
    const plain = (): { person: ShownPerson } => ({ person: { name: 'Ана' } });
    defineRoute({ contract: show, access, rateLimit, handler: plain });
    expect(person.parse({ name: 'Ана' })).toEqual({ name: 'Ана' });
  });
});
