import { isSolved, TASK_ANSWER } from '@rodnapamet/contracts/task';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ask } from './ask.ts';

const fetched = vi.fn<typeof fetch>();
beforeEach(() => {
  fetched.mockReset();
  vi.stubGlobal('fetch', fetched);
});

it('sends what it is given, and brings back the answer', async () => {
  fetched.mockResolvedValue(Response.json({ word: 'да' }));
  expect(await ask('POST', '/api/words', { word: 'не' })).toEqual({
    outcome: 'done',
    body: { word: 'да' },
  });
  expect(fetched.mock.calls[0]).toMatchObject([
    '/api/words',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"word":"не"}' },
  ]);
});

it('sends no content if there is none', async () => {
  fetched.mockResolvedValue(Response.json({}));
  await ask('DELETE', '/api/words');
  expect(fetched.mock.calls[0]?.[1]).not.toHaveProperty('body');
  expect(fetched.mock.calls[0]?.[1]).not.toHaveProperty('headers');
});

it.each([
  [401, 'notYou'],
  [404, 'gone'],
  [409, 'taken'],
  [429, 'tooMany'],
  [500, 'failed'],
  [403, 'failed'],
])('tells apart why something was refused: %i', async (status, outcome) => {
  fetched.mockResolvedValue(Response.json({ error: { code: '' } }, { status }));
  expect(await ask('POST', '/', {})).toEqual({ outcome });
});

it('knows a sign-in that only needs a code from an app', async () => {
  const error = { code: 'second_step', secondStep: { id: '1' } };
  fetched.mockResolvedValue(Response.json({ error }, { status: 401 }));
  expect(await ask('POST', '/', {})).toEqual({ outcome: 'notYou', half: '1' });
});

it('knows which item has the same file already', async () => {
  const error = { code: 'conflict', duplicateOf: '1' };
  fetched.mockResolvedValue(Response.json({ error }, { status: 409 }));
  expect(await ask('POST', '/', {})).toEqual({ outcome: 'taken', duplicateOf: '1' });
});

it('understands a refusal that is not in our words', async () => {
  fetched.mockResolvedValue(new Response('<html>', { status: 429 }));
  expect(await ask('POST', '/', {})).toEqual({ outcome: 'tooMany' });
});

it('names the fields that were wrong', async () => {
  const error = { fields: ['body.email', 'body.password'] };
  fetched.mockResolvedValue(Response.json({ error }, { status: 400 }));
  expect(await ask('POST', '/', {})).toEqual({ outcome: 'wrong', fields: ['email', 'password'] });
});

it.each([
  ['nobody answers', () => Promise.reject(new TypeError('offline'))],
  ['something else answers', () => Promise.resolve(new Response('<html>'))],
  ['something else refuses', () => Promise.resolve(new Response('<html>', { status: 400 }))],
])('does not throw when %s', async (_, answer) => {
  fetched.mockImplementation(answer);
  expect(await ask('GET', '/')).toEqual({ outcome: 'failed' });
});

describe('when the server wants to see some work first', () => {
  const challenge = 'c'.repeat(39);
  const asks = () =>
    Response.json(
      { error: { code: 'task_required', task: { challenge, zeros: 4 } } },
      { status: 428 },
    );

  it('does it, and sends the same again', async () => {
    fetched.mockResolvedValueOnce(asks()).mockResolvedValueOnce(Response.json({ word: 'да' }));
    expect(await ask('POST', '/api/words', { word: 'не' })).toEqual({
      outcome: 'done',
      body: { word: 'да' },
    });
    const [first, second] = fetched.mock.calls.map(([to, how]) => ({ to, body: how?.body }));
    expect(second).toEqual(first);
    const headers = fetched.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(headers).toMatchObject({ 'content-type': 'application/json' });
    expect(isSolved(headers[TASK_ANSWER] ?? '', 4)).toBe(true);
  });

  it('does it once and not for ever', async () => {
    fetched.mockImplementation(() => Promise.resolve(asks()));
    expect(await ask('POST', '/', {})).toEqual({ outcome: 'failed' });
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
