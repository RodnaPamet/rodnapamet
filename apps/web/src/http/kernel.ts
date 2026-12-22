import { createHash, createHmac, randomUUID } from 'node:crypto';
import { Refusal, type Answer, type Contract, type Input } from '@rodnapamet/contracts';
import { whereItBroke, type Member, type Viewer } from '@rodnapamet/domain';
import type { Access } from './access.ts';
import { readJson } from './body.ts';
import { callerOf } from './caller.ts';
import type { RateLimit } from './rate-limit.ts';
import type { Log } from '@rodnapamet/core/log';

/** What the kernel needs from the rest of the server. Tests give it simpler ones. */
export interface Ports {
  /** Whether the request has the password, if the site is behind one. */
  readonly mayEnter: (request: Request) => boolean;
  readonly viewerOf: (request: Request) => Promise<Viewer>;
  readonly ledger: () => Ledger;
  /** Makes the names of counters useless to whoever reads them. */
  readonly secret: () => string;
  readonly log: Log;
}

/** The part of the database that the kernel uses: see packages/db. */
export interface Ledger {
  readonly count: (
    bucket: string,
    seconds: number,
  ) => Promise<{ readonly requests: number; readonly startsAgain: Date }>;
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
  readonly rateLimitForAll?: RateLimit;
  readonly handler: (
    question: Input<C> & { readonly viewer: V; readonly requestId: string },
  ) => Promise<Answer<C>> | Answer<C>;
  /** Largest body that is read. 100 KB if left out. Files do not come this way. */
  readonly maxBytes?: number;
}

/** What Next calls. The contract stays readable, so that a test can compare it with the folder. */
export interface Route {
  (request: Request, context?: { readonly params: Promise<object> }): Promise<Response>;
  readonly contract: Contract;
}

interface Outcome {
  readonly status: number;
  readonly body: unknown;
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
      return Response.json(outcome.body, {
        status: outcome.status,
        headers: {
          'cache-control': 'no-store',
          'server-timing': `total;dur=${milliseconds}`,
          'x-request-id': requestId,
          ...(wait !== undefined && { 'retry-after': `${wait}` }),
        },
      });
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
  const { contract, access, rateLimit, rateLimitForAll, handler } = declaration;
  if (!access.isOutsideTheWall && !ports.mayEnter(request)) throw new Refusal('unauthenticated');
  const viewer = await ports.viewerOf(request);
  const caller = viewer.kind === 'member' ? viewer.id : callerOf(request);
  await count(ports, contract, rateLimit, caller);
  if (!access.admits(viewer)) {
    throw new Refusal(viewer.kind === 'visitor' ? 'unauthenticated' : 'forbidden');
  }
  const input = await read(contract, request, params, declaration.maxBytes ?? 100_000);
  return once(ports, contract, viewer, request, input, async () => {
    if (rateLimitForAll) await count(ports, contract, rateLimitForAll, 'everybody');
    const result = await handler({ ...input, viewer, requestId });
    // Drops everything that the contract does not name. What does not fit is our mistake.
    return { status: contract.status ?? 200, body: await contract.response.parseAsync(result) };
  });
}

async function count(
  { ledger, secret }: Ports,
  { method, path }: Contract,
  limit: RateLimit,
  caller: string,
): Promise<void> {
  if ('unlimited' in limit) return;
  const bucket = createHmac('sha256', secret()).update(`${method} ${path} ${caller}`).digest('hex');
  let counted;
  try {
    counted = await ledger().count(bucket, limit.seconds);
  } catch (cause) {
    throw new Error('Requests can not be counted.', { cause });
  }
  if (counted.requests > limit.requests) {
    const wait = Math.ceil((counted.startsAgain.getTime() - Date.now()) / 1000);
    throw new Refusal('rate_limited', { retryAfter: Math.max(1, wait) });
  }
}

async function read<C extends Contract>(
  { params, query, body }: C,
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
  if (body) await check('body', body, await readJson(request, maxBytes));
  if (wrong.length > 0) throw new Refusal('bad_request', { fields: [...new Set(wrong)] });
  return input as Input<C>;
}

/**
 * Does the work once for each Idempotency-Key, however often the request arrives. The key belongs to
 * a member, so a visitor who sends one is told that it can not be honoured.
 */
async function once(
  { ledger }: Ports,
  { method, path }: Contract,
  viewer: Viewer,
  request: Request,
  input: object,
  work: () => Promise<Outcome>,
): Promise<Outcome> {
  const key = request.headers.get('idempotency-key');
  if (key === null || method === 'GET') return work();
  if (viewer.kind !== 'member' || !IDEMPOTENCY_KEY.test(key)) {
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
