import { beforeEach, expect, it, vi } from 'vitest';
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
  [429, 'tooMany'],
  [500, 'failed'],
  [403, 'failed'],
])('tells apart why something was refused: %i', async (status, outcome) => {
  fetched.mockResolvedValue(Response.json({ error: { code: '' } }, { status }));
  expect(await ask('POST', '/', {})).toEqual({ outcome });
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
