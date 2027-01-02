import { createHash, randomUUID } from 'node:crypto';
import {
  nextPage,
  Refusal,
  wayToFile,
  type Answer,
  type Contract,
  type Input,
  type ErrorCode,
} from '@rodnapamet/contracts';
import type { NewSession, Recognised } from '@rodnapamet/core/accounts';
import type { Log } from '@rodnapamet/core/log';
import {
  deviceOf,
  VISITOR,
  whereItBroke,
  type Member,
  type Standing,
  type Viewer,
} from '@rodnapamet/domain';
import type { Access } from './access.ts';
import { readForm, readJson } from './body.ts';
import { callerOf } from './caller.ts';
import { countCaller, countShared, type Counter, type Shared } from './counting.ts';
import type { RateLimit, SharedLimit } from './rate-limit.ts';
import { knownBrowser, knownCookie, sessionCookie, ticketCookie, ticketOf } from './session.ts';

/** What the kernel needs from the rest of the server. Tests give it simpler ones. */
export interface Ports extends Counter {
  /** Why the request may not enter, if the site is not open to everybody: see wall.ts. */
  readonly turnsAway: (request: Request) => ErrorCode | undefined;
  /** Who has signed in on the device that asks, if anybody. */
  readonly whoAsks: (request: Request) => Promise<Recognised | undefined>;
  /** The header in which the program in front of the site says who asks, if it has one of its own. */
  readonly callerHeader: () => string | undefined;
  readonly ledger: () => Ledger;
  readonly log: Log;
}

/** The part of the database that the kernel uses: see packages/db. */
export interface Ledger extends ReturnType<Counter['ledger']> {
  readonly begin: (
    member: Member,
    key: string,
    requestHash: string,
  ) => Promise<
    | { readonly state: 'new' | 'running' | 'different' }
    | { readonly state: 'answered'; readonly status: number; readonly body: unknown }
  >;
  readonly finish: (member: Member, key: string, status: number, body: unknown) => Promise<void>;
  readonly abandon: (member: Member, key: string) => Promise<void>;
}

export interface Declaration<C extends Contract, V extends Viewer> {
  readonly contract: C;
  readonly access: Access<V>;
  readonly rateLimit: RateLimit;
  /**
   * How often everybody together may ask, for work that costs a person's time, such as a letter.
   * Only requests that are right count, so nobody can use it up with nonsense.
   */
  readonly rateLimitForAll?: SharedLimit;
  /**
   * How often anybody may ask about the same thing, from wherever, for example about one e-mail
   * address. It stops those who come from many places. Only requests that are right count.
   */
  readonly rateLimitFor?: SharedLimit & {
    readonly what: (input: Input<C>) => string;
    /** Browsers in which somebody has signed in with this very address count apart. */
    readonly countsKnownBrowsersApart?: true;
  };
  /**
   * The request or its answer has a password or a token. It is then never remembered for an
   * Idempotency-Key, because that would write the secret down.
   */
  readonly isSecret?: true;
  /**
   * For so many seconds a browser need not ask again. Only for what is the same for everybody and
   * may be a little old. Every other answer is kept nowhere.
   */
  readonly keepFor?: number;
  /**
   * Programs on the pages of other sites may read the answer too. Only for what is the same for everybody, and a
   * browser sends nothing with such a question that says who has signed in here.
   */
  readonly isForOtherSites?: true;
  readonly handler: (question: Asked<C, V>) => Promise<Answer<C>> | Answer<C>;
  /** Largest body that is read. 100 KB if left out. Files do not come this way. */
  readonly maxBytes?: number;
}

type Asked<C extends Contract, V extends Viewer> = Input<C> & {
  readonly viewer: V;
  /** The session with which a member asks. */
  readonly session: V extends Member ? string : undefined;
  /** What that member may do. */
  readonly standing: V extends Member ? Standing : undefined;
  readonly browser: Browser;
  readonly requestId: string;
};

export interface Browser {
  /** What members read in the list of their devices, such as "Firefox, Windows". */
  readonly name: string;
  /** Signs this browser in with the answer, if the request succeeds. */
  readonly keep: (session: NewSession) => void;
  /** The opposite. */
  readonly forget: () => void;
  /** What it brings back from a visit to Google or Apple. */
  readonly ticket: string | undefined;
  /** Gives it a ticket for such a visit. */
  readonly giveTicket: (ticket: string) => void;
  /** Notes that whoever uses it has proved that these addresses are theirs. */
  readonly remember: (...addresses: readonly string[]) => void;
}

/** What Next calls. The contract stays readable, so that a test can compare it with the folder. */
export interface Route {
  (request: Request, context?: { readonly params: Promise<object> }): Promise<Response>;
  readonly contract: Contract;
}

interface Outcome {
  readonly status: number;
  readonly body: unknown;
  readonly cookies?: readonly string[];
}

const IDEMPOTENCY_KEY = /^[\w-]{8,100}$/u;

/**
 * Makes the function that turns a declaration into a route. Every request takes the same steps in the
 * same order: count it, check who asks, check what is asked, do the work, check what is answered.
 */
export function createKernel(ports: Ports) {
  return function defineRoute<const C extends Contract, V extends Viewer>(
    declaration: Declaration<C, V>,
  ): Route {
    const { contract } = declaration;
    const route = async (request: Request, context?: { readonly params: Promise<object> }) => {
      const [requestId, start] = [randomUUID(), performance.now()];
      let refusal: Refusal | undefined;
      let broken: unknown;
      let outcome: Outcome;
      try {
        outcome = await answer(ports, declaration, request, await context?.params, requestId);
      } catch (error) {
        if (!(error instanceof Refusal)) broken = error;
        refusal = error instanceof Refusal ? error : new Refusal('internal');
        outcome = { status: refusal.status, body: refusal.toBody(requestId) };
      }
      const milliseconds = Math.round(performance.now() - start);
      ports.log({
        requestId,
        route: `${contract.method} ${contract.path}`,
        status: outcome.status,
        milliseconds,
        ...(refusal && { refusal: refusal.code }),
        ...(broken !== undefined && { broken: whereItBroke(broken) }),
      });
      const wait = refusal?.details.retryAfter;
      const keepFor = refusal ? undefined : declaration.keepFor;
      const response = Response.json(outcome.body, {
        status: outcome.status,
        headers: {
          'cache-control': keepFor ? `private, max-age=${keepFor}` : 'no-store',
          'server-timing': `total;dur=${milliseconds}`,
          'x-request-id': requestId,
          ...(contract.type && !refusal && { 'content-type': contract.type }),
          ...(declaration.isForOtherSites && { 'access-control-allow-origin': '*' }),
          ...(wait !== undefined && { 'retry-after': `${wait}` }),
          ...(outcome.status === 303 && { location: nextPage.parse(outcome.body).address }),
          ...(outcome.status === 307 && { location: wayToFile.parse(outcome.body).address }),
        },
      });
      for (const cookie of outcome.cookies ?? []) response.headers.append('set-cookie', cookie);
      return response;
    };
    return Object.assign(route, { contract });
  };
}

async function answer<C extends Contract, V extends Viewer>(
  ports: Ports,
  declaration: Declaration<C, V>,
  request: Request,
  params: object | undefined,
  requestId: string,
): Promise<Outcome> {
  const { contract, access, rateLimit, rateLimitFor, rateLimitForAll, handler } = declaration;
  const reason = access.isOutsideTheWall ? undefined : ports.turnsAway(request);
  if (reason) throw new Refusal(reason);
  const mayBeForeign = contract.method === 'GET' || contract.isFromElsewhere;
  if (!mayBeForeign && isFromAnotherSite(request)) throw new Refusal('forbidden');
  // Another site must not do anything here in the name of whoever it sends.
  const signedIn = contract.isFromElsewhere ? undefined : await ports.whoAsks(request);
  const viewer: Viewer = signedIn?.member ?? VISITOR;
  await countCaller(ports, contract, rateLimit, () =>
    viewer.kind === 'member' ? viewer.id : callerOf(request, ports.callerHeader()),
  );
  if (!access.admits(viewer, signedIn?.standing)) {
    throw new Refusal(viewer.kind === 'visitor' ? 'unauthenticated' : 'forbidden');
  }
  const input = await read(contract, request, params, declaration.maxBytes ?? 100_000);
  return once(ports, declaration, viewer, request, input, async () => {
    const shared: Shared[] = [];
    if (rateLimitFor) {
      const what = rateLimitFor.what(input);
      const browser =
        rateLimitFor.countsKnownBrowsersApart && knownBrowser(request, ports.secret(), what);
      shared.push({ ...rateLimitFor, about: `about ${what}${browser ? ` in ${browser}` : ''}` });
    }
    if (rateLimitForAll) shared.push({ ...rateLimitForAll, about: 'everybody' });
    await countShared(ports, contract, request, shared);
    const cookies: string[] = [];
    const browser: Browser = {
      name: deviceOf(request.headers.get('user-agent') ?? ''),
      keep: (session) => {
        cookies.push(sessionCookie(request, session));
      },
      forget: () => {
        cookies.push(sessionCookie(request));
      },
      ticket: ticketOf(request),
      giveTicket: (ticket) => {
        cookies.push(ticketCookie(request, ticket));
      },
      remember: (...addresses) => {
        cookies.push(knownCookie(request, ports.secret(), addresses));
      },
    };
    // A member always has these, but the compiler can not see that they come together.
    const { session, standing } = { ...signedIn } as Pick<Asked<C, V>, 'session' | 'standing'>;
    const asked = { ...input, viewer, session, standing, browser, requestId };
    const result = await handler(asked);
    // Drops everything that the contract does not name. What does not fit is our mistake.
    const body: unknown = await contract.response.parseAsync(result);
    return { status: contract.status ?? 200, body, cookies };
  });
}

/**
 * Whether a page of somebody else makes the browser ask. Such a page could use the session of whoever
 * looks at it. Browsers do not let pages change this header; programs and old browsers do not send it.
 */
const isFromAnotherSite = ({ headers }: Request) =>
  /^(?:cross|same)-site$/u.test(headers.get('sec-fetch-site') ?? '');

async function read<C extends Contract>(
  { params, query, body, isFromElsewhere }: C,
  request: Request,
  given: object | undefined,
  maxBytes: number,
): Promise<Input<C>> {
  const wrong: string[] = [];
  const input: Record<string, unknown> = {};
  const check = async (part: string, schema: Contract['body'], value: unknown) => {
    if (!schema) return;
    const { success, data, error } = await schema.safeParseAsync(value);
    if (success) input[part] = data;
    else wrong.push(...error.issues.map(({ path }) => [part, ...path].join('.')));
  };
  await check('params', params, given ?? {});
  await check('query', query, Object.fromEntries(new URL(request.url).searchParams));
  if (body) {
    const readBody = isFromElsewhere ? readForm : readJson;
    await check('body', body, await readBody(request, maxBytes));
  }
  if (wrong.length > 0) throw new Refusal('bad_request', { fields: [...new Set(wrong)] });
  return input as Input<C>;
}

/**
 * Does the work once for each Idempotency-Key, however often the request arrives. The key belongs to
 * a member, so a visitor who sends one is told that it can not be honoured.
 */
async function once(
  { ledger }: Ports,
  {
    contract: { method, path },
    isSecret,
  }: Pick<Declaration<Contract, never>, 'contract' | 'isSecret'>,
  viewer: Viewer,
  request: Request,
  input: object,
  work: () => Promise<Outcome>,
): Promise<Outcome> {
  const key = request.headers.get('idempotency-key');
  if (key === null || method === 'GET') return work();
  if (viewer.kind !== 'member' || isSecret || !IDEMPOTENCY_KEY.test(key)) {
    throw new Refusal('bad_request', { fields: ['idempotency-key'] });
  }
  const { begin, finish, abandon } = ledger();
  const hash = createHash('sha256')
    .update(JSON.stringify([method, path, input]))
    .digest('hex');
  const earlier = await begin(viewer, key, hash);
  if (earlier.state === 'answered') return { status: earlier.status, body: earlier.body };
  if (earlier.state !== 'new') throw new Refusal('conflict', { fields: ['idempotency-key'] });
  let outcome: Outcome;
  try {
    outcome = await work();
  } catch (error) {
    await abandon(viewer, key);
    throw error;
  }
  await finish(viewer, key, outcome.status, outcome.body);
  return outcome;
}
