import { errorBody, Refusal, type ErrorCode } from './error.ts';
import type { Contract, Question, Result } from './contract.ts';
import { solveTask, TASK_ANSWER } from './task.ts';

export interface ClientOptions {
  /** Where the site is. In a browser "" means the site itself. */
  readonly baseUrl: string;
  readonly fetch?: typeof globalThis.fetch;
  /** Added to each request, for example the session of the app. */
  readonly headers?: () => Promise<Record<string, string>> | Record<string, string>;
}

interface Extra {
  /** Makes it safe to send a write again: the same key gets the same answer and happens once. */
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
}

/** Asks our own API. An answer that says "no" is thrown as the Refusal that the server threw. */
export type Client = <C extends Contract>(
  contract: C,
  ...rest: Partial<Question<C>> extends Question<C>
    ? [question?: Question<C>, extra?: Extra]
    : [question: Question<C>, extra?: Extra]
) => Promise<Result<C>>;

/** What can stand in an address. */
type Named = Readonly<Record<string, string | number | boolean | undefined>>;

interface Parts {
  readonly params?: Named;
  readonly query?: Named;
  readonly body?: unknown;
}

export function createClient({ baseUrl, fetch: ask = fetch, headers }: ClientOptions): Client {
  return async (contract, question?: Parts, { idempotencyKey, signal }: Extra = {}) => {
    const { body } = question ?? {};
    const send = async (more: Record<string, string>) => {
      const response = await ask(baseUrl + addressOf(contract, question), {
        method: contract.method,
        headers: {
          accept: 'application/json',
          ...(body !== undefined && { 'content-type': 'application/json' }),
          ...(idempotencyKey !== undefined && { 'idempotency-key': idempotencyKey }),
          ...(await headers?.()),
          ...more,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        ...(signal && { signal }),
      });
      const answer: unknown = await response.json().catch(() => undefined);
      return response.ok ? { answer } : { refusal: refusalFrom(response, answer) };
    };
    let { answer, refusal } = await send({});
    const task = refusal?.details.task;
    if (task) ({ answer, refusal } = await send({ [TASK_ANSWER]: await solveTask(task) }));
    if (refusal) throw refusal;
    return contract.response.parse(answer) as Result<typeof contract>;
  };
}

function addressOf({ path }: Contract, { params, query }: Parts = {}): string {
  const address = path.replaceAll(/\{(\w+)\}/gu, (_, name: string) =>
    encodeURIComponent(String(params?.[name])),
  );
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== undefined) search.set(name, String(value));
  }
  return search.size > 0 ? `${address}?${search.toString()}` : address;
}

/** Something between us and the server may answer in its own words, for example a page of a proxy. */
function refusalFrom(response: Response, answer: unknown): Refusal {
  const ours = errorBody.safeParse(answer);
  const code: ErrorCode = response.status >= 500 ? 'unavailable' : 'bad_request';
  const { fields, task, secondStep, duplicateOf } = ours.data?.error ?? {};
  const wait = Number(response.headers.get('retry-after') ?? Number.NaN);
  return new Refusal(ours.success ? ours.data.error.code : code, {
    ...(fields && { fields }),
    ...(task && { task }),
    ...(secondStep && { secondStep }),
    ...(duplicateOf && { duplicateOf }),
    ...(Number.isFinite(wait) && { retryAfter: wait }),
  });
}
