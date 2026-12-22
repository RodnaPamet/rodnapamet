import { defineContract, Refusal, TASK_ANSWER, type Task } from '@rodnapamet/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { countShared, type Counter, type Shared } from './counting.ts';
import { perDay, perHour } from './rate-limit.ts';

// Finding real answers has its own tests, and takes a while. Here the number 7 is right.
vi.mock('@rodnapamet/contracts', async (original) => ({
  ...(await original<object>()),
  isSolved: (answer: string) => answer.endsWith('.7'),
}));
const solve = ({ challenge }: Task) => `${challenge}.7`;

const contract = defineContract({
  method: 'POST',
  path: '/api/v1/sessions',
  summary: 'Sign in',
  response: z.object({}),
});

/** Counts for ever, as the database does within the time of a limit. */
let counted: Map<string, number>;
const counter: Counter = {
  ledger: () => ({
    count: (bucket) => {
      const requests = (counted.get(bucket) ?? 0) + 1;
      counted.set(bucket, requests);
      return Promise.resolve({ requests, startsAgain: new Date(Date.now() + 5000) });
    },
  }),
  secret: () => 'secret of the test',
};

beforeEach(() => {
  counted = new Map();
});

const ANA = { limit: perHour(5), free: 2, about: 'about ana@example.invalid' };
const BORIS = { ...ANA, about: 'about boris@example.invalid' };

/** What becomes of a request: nothing, or the code of the refusal and what it brings. */
async function ask(limits: readonly Shared[], answer?: string) {
  const headers = answer === undefined ? {} : { [TASK_ANSWER]: answer };
  const request = new Request('https://example.test/', { headers });
  try {
    await countShared(counter, contract, request, limits);
    return { code: 'fine' };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { code: error.code, ...error.details };
  }
}

/** As our own clients do: with a task only if they are asked for one. */
async function askLikeClients(limits: readonly Shared[]) {
  const { code, task } = (await ask(limits)) as { code: string; task?: Task };
  return task ? (await ask(limits, solve(task))).code : code;
}

const times = async <T>(many: number, work: () => Promise<T>) => {
  const results: T[] = [];
  for (let time = 0; time < many; time++) results.push(await work());
  return results;
};

describe('what many share', () => {
  it('costs nothing at first, then a task each time, and then it has an end', async () => {
    expect(await times(2, async () => (await ask([ANA])).code)).toEqual(['fine', 'fine']);
    expect((await ask([ANA])).code).toBe('task_required');
    expect(await times(4, () => askLikeClients([ANA]))).toEqual([
      'fine',
      'fine',
      'fine',
      'rate_limited',
    ]);
  });

  it('can not be used up by those who do no task, however often they ask', async () => {
    await times(500, () => ask([ANA]));
    expect(await times(3, () => askLikeClients([ANA]))).toEqual(['fine', 'fine', 'fine']);
  });

  it('is one thing for each address', async () => {
    await times(9, () => askLikeClients([ANA]));
    expect((await ask([BORIS])).code).toBe('fine');
  });

  it('may cost a task from the first time on', async () => {
    const phone = { limit: perDay(1), free: 0, about: 'about +359888123456' };
    expect((await ask([phone])).code).toBe('task_required');
    expect(await times(2, () => askLikeClients([phone]))).toEqual(['fine', 'rate_limited']);
  });

  it('counts for everybody only what somebody has paid for', async () => {
    const phone = { limit: perDay(5), free: 0, about: 'about +359888123456' };
    const everybody = { limit: perHour(2), about: 'everybody' };
    await times(9, () => ask([phone, everybody]));
    expect(await times(3, () => askLikeClients([phone, everybody]))).toEqual([
      'fine',
      'fine',
      'rate_limited',
    ]);
  });

  it('asks for the harder of two tasks', async () => {
    const all = { limit: perDay(200), free: 1, about: 'everybody' };
    await times(9, () => ask([all]));
    // The first one too many about Ana, and the eighth one too many of all.
    await times(2, () => ask([ANA]));
    expect(await ask([ANA, all])).toMatchObject({ task: { zeros: 19 } });
  });
});

describe('the answer to a task', () => {
  const taskFor = async (limits: readonly Shared[]) => {
    await times(2, () => ask(limits));
    return (await ask(limits)) as { task: Task };
  };

  it('is good for one request', async () => {
    const answer = solve((await taskFor([ANA])).task);
    expect((await ask([ANA], answer)).code).toBe('fine');
    const again = await ask([ANA], answer);
    expect(again.code).toBe('task_required');
    expect(again).not.toMatchObject({ task: { challenge: answer.split('.')[0] } });
  });

  it('is good only for what the task was about', async () => {
    const answer = solve((await taskFor([ANA])).task);
    await times(2, () => ask([BORIS]));
    expect((await ask([BORIS], answer)).code).toBe('task_required');
    expect((await ask([ANA], answer)).code).toBe('fine');
  });
});

it('says so when nothing can be counted', async () => {
  const cause = new Error('offline');
  const broken: Counter = { ...counter, ledger: () => ({ count: () => Promise.reject(cause) }) };
  await expect(
    countShared(broken, contract, new Request('https://example.test/'), [ANA]),
  ).rejects.toMatchObject({ message: 'Requests can not be counted.', cause });
});
