import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createClient } from './client.ts';
import { defineContract } from './contract.ts';
import { Refusal } from './error.ts';
import { isSolved, TASK_ANSWER } from './task.ts';

const getVillage = defineContract({
  method: 'GET',
  path: '/api/v1/villages/{id}/names/{language}',
  summary: 'One name of a village',
  params: z.object({ id: z.number(), language: z.string() }),
  query: z.object({ old: z.boolean().optional(), from: z.number().optional() }),
  response: z.object({ name: z.string() }),
});
const addVillage = defineContract({
  method: 'POST',
  path: '/api/v1/villages',
  summary: 'Add a village',
  body: z.object({ name: z.string() }),
  response: z.object({ id: z.number() }),
});
const list = defineContract({
  method: 'GET',
  path: '/api/v1/villages',
  summary: 'All villages',
  response: z.object({}),
});

/** A server that always gives this answer, and remembers what it was asked. */
function server(answer: Response) {
  const asked = vi.fn<typeof fetch>().mockResolvedValue(answer);
  return { asked, fetch: asked };
}

describe('a question', () => {
  it('puts everything where the contract says', async () => {
    const { asked, fetch } = server(Response.json({ name: 'Бов' }));
    const ask = createClient({ baseUrl: 'https://example.test', fetch });
    const question = { params: { id: 7, language: 'bg/old' }, query: { old: true } };
    expect(await ask(getVillage, question)).toEqual({ name: 'Бов' });
    const [url, init] = asked.mock.calls[0] ?? [];
    expect(url).toBe('https://example.test/api/v1/villages/7/names/bg%2Fold?old=true');
    expect(init).toEqual({ method: 'GET', headers: { accept: 'application/json' } });
  });

  it('leaves out what was not asked for', async () => {
    const { asked, fetch } = server(Response.json({}));
    const ask = createClient({ baseUrl: '', fetch });
    await ask(list);
    await expect(
      ask(getVillage, { params: { id: 7, language: 'bg' }, query: { old: undefined } }),
    ).rejects.toThrow();
    expect(asked.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/villages',
      '/api/v1/villages/7/names/bg',
    ]);
  });

  it('sends a body, a key against repetition, a way to stop, and what is added to all', async () => {
    const { asked, fetch } = server(Response.json({ id: 1 }));
    const headers = () => Promise.resolve({ authorization: 'Bearer x' });
    const ask = createClient({ baseUrl: '', fetch, headers });
    const { signal } = new AbortController();
    await ask(addVillage, { body: { name: 'Бов' } }, { idempotencyKey: 'key-000001', signal });
    expect(asked.mock.calls[0]?.[1]).toEqual({
      method: 'POST',
      body: '{"name":"Бов"}',
      signal,
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'idempotency-key': 'key-000001',
        authorization: 'Bearer x',
      },
    });
  });

  it('uses the network when nothing else is given', async () => {
    const { asked, fetch } = server(Response.json({}));
    vi.stubGlobal('fetch', fetch);
    await createClient({ baseUrl: '' })(list);
    expect(asked).toHaveBeenCalledOnce();
  });
});

describe('an answer', () => {
  const answered = (answer: Response) =>
    createClient({ baseUrl: '', ...server(answer) })(addVillage, { body: { name: 'Бов' } });

  it('may have fields that this version does not know', async () => {
    expect(await answered(Response.json({ id: 1, colour: 'red' }))).toEqual({ id: 1 });
  });

  it('is refused when it lacks what the contract promises', async () => {
    await expect(answered(Response.json({}))).rejects.toThrow(z.ZodError);
  });

  it('that says no becomes the refusal of the server', async () => {
    const error = { code: 'rate_limited', message: 'x', requestId: 'r-1', fields: ['body.name'] };
    const answer = Response.json({ error }, { status: 429, headers: { 'retry-after': '12' } });
    await expect(answered(answer)).rejects.toMatchObject({
      name: 'Refusal',
      code: 'rate_limited',
      details: { fields: ['body.name'], retryAfter: 12 },
    });
  });

  it('that asks for the second step says which one', async () => {
    const secondStep = { id: '0f4ab1ad-6a7b-4f3b-9d0f-0a7f1e5f2c11' };
    const answer = Response.json(new Refusal('second_step', { secondStep }).toBody('r-1'), {
      status: 401,
    });
    await expect(answered(answer)).rejects.toMatchObject({
      code: 'second_step',
      details: { secondStep },
    });
  });

  it('that knows the same file already says where it is', async () => {
    const duplicateOf = '0f4ab1ad-6a7b-4f3b-9d0f-0a7f1e5f2c11';
    const answer = Response.json(new Refusal('conflict', { duplicateOf }).toBody('r-1'), {
      status: 409,
    });
    await expect(answered(answer)).rejects.toMatchObject({
      code: 'conflict',
      details: { duplicateOf },
    });
  });

  it('that asks for a task first is followed by the same request with the answer', async () => {
    const task = { challenge: 'c'.repeat(39), zeros: 4 };
    const asks = () =>
      Response.json(new Refusal('task_required', { task }).toBody('r-1'), { status: 428 });
    const fetched = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(asks())
      .mockResolvedValueOnce(Response.json({ id: 1 }))
      .mockImplementation(() => Promise.resolve(asks()));
    const client = createClient({ baseUrl: '', fetch: fetched });
    const question = { body: { name: 'Бов' } };
    expect(await client(addVillage, question)).toEqual({ id: 1 });
    const [first, second] = fetched.mock.calls;
    expect(second?.[0]).toBe(first?.[0]);
    const { [TASK_ANSWER]: answer, ...others } = second?.[1]?.headers as Record<string, string>;
    expect(isSolved(answer ?? '', task.zeros)).toBe(true);
    expect({ ...second?.[1], headers: others }).toEqual(first?.[1]);
    // Whoever is asked again and again stops, because something must be wrong.
    await expect(client(addVillage, question)).rejects.toMatchObject({ code: 'task_required' });
    expect(fetched).toHaveBeenCalledTimes(4);
  });

  it.each([
    [502, 'unavailable'],
    [418, 'bad_request'],
  ])('with status %d that is not ours counts as %s', async (status, code) => {
    const page = new Response('<html>', { status });
    await expect(answered(page)).rejects.toMatchObject({ code, details: {} });
  });
});
