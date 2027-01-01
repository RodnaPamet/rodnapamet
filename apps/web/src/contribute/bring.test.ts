// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { addresses, answer, startAfresh } from '../../tests/answers.ts';
import type { sendFile, Sent } from '../uploads/send.ts';
import { bring, groupsOf, inOrder, type Fate, type Together, type What } from './bring.ts';

const PATHS = {
  ...{ begin: '/items', remove: '/items/{id}' },
  paths: { announce: '/a/{id}', addresses: '/b/{id}', arrival: '/c/{id}' },
};
const photo = (name: string) => new File([name], `${name}.jpg`, { type: 'image/jpeg' });
const FILES = [photo('one'), photo('two'), photo('three')];

beforeEach(startAfresh);

/** Brings the files, each of which fares as told, and says how. */
async function fates(
  way: Together | { readonly what: What; readonly together: Together },
  outcomes: readonly Sent[],
  signal?: AbortSignal,
) {
  const seen: Fate[][] = FILES.map(() => []);
  const send = vi.fn<typeof sendFile>();
  for (const outcome of outcomes) {
    send.mockImplementationOnce((_, { onCourse }) => {
      onCourse({ now: 'sending', sent: 1 });
      return Promise.resolve(outcome);
    });
  }
  const choice = typeof way === 'string' ? { what: 'photo' as const, together: way } : way;
  const items = await bring(FILES, choice, {
    ...{ paths: PATHS, send, signal: signal ?? new AbortController().signal },
    onFate: (place, fate) => seen[place]?.push(fate),
  });
  return { items, send, last: seen.map((all) => all.at(-1)), seen };
}

const THERE: Sent = { outcome: 'arrived', id: 'f' };

it('makes an item of each photograph, of all of them, or of the two sides of one', () => {
  expect(groupsOf(FILES, 'separate')).toEqual(FILES.map((file) => [file]));
  expect(groupsOf(FILES, 'album')).toEqual([FILES]);
  expect(groupsOf(FILES, 'sides')).toEqual([FILES]);
});

it('puts the pages of a book in the order of their names, and leaves photographs as they were chosen', () => {
  const pages = ['page 10', 'page 2', 'Page 1'].map(photo);
  expect(inOrder(pages, 'book').map(({ name }) => name)).toEqual([
    ...['Page 1.jpg', 'page 2.jpg', 'page 10.jpg'],
  ]);
  expect(inOrder(pages, 'photo')).toBe(pages);
});

it.each([
  ['pages', ['1', '1', '1']],
  ['separate', ['1', '2', '3']],
] as const)('makes documents of files that are %s', async (together, items) => {
  for (const id of new Set(items)) answer(201, { id });
  const { send } = await fates({ what: 'document', together }, [THERE, THERE, THERE]);
  expect(send.mock.calls.map(([, { item, kind }]) => [item, kind])).toEqual(
    items.map((item) => [item, 'document']),
  );
});

it('begins an item for each photograph, and tells how each of them fares', async () => {
  for (const id of ['1', '2', '3']) answer(201, { id });

  const { items, last, send, seen } = await fates('separate', [THERE, THERE, THERE]);

  expect(items).toEqual(['1', '2', '3']);
  expect(last).toEqual(FILES.map(() => ({ now: 'is there' })));
  expect(seen[1]?.[0]).toEqual({ now: 'goes', course: { now: 'sending', sent: 1 } });
  expect(send.mock.calls.map(([file, { item, kind }]) => [file.name, item, kind])).toEqual([
    ['one.jpg', '1', 'photo'],
    ['two.jpg', '2', 'photo'],
    ['three.jpg', '3', 'photo'],
  ]);
});

it('puts an album into one item, and keeps it without the ones that did not come', async () => {
  answer(201, { id: '1' });
  const film: Sent = { outcome: 'wrong', wrong: 'film' };

  const { items, last } = await fates('album', [THERE, film, THERE]);

  expect(items).toEqual(['1']);
  expect(last[1]).toEqual({ now: 'failed', why: film });
  expect(addresses()).toEqual(['/items']);
});

it('leaves no empty draft behind', async () => {
  answer(201, { id: '1' });
  answer(200, {});
  const double: Sent = { outcome: 'double', item: 'x' };

  // Each of them is somewhere else, and there it is not ours to touch.
  const gone: Sent = { outcome: 'gone' };
  const { items, last } = await fates('album', [double, gone, double, gone, double, gone]);

  expect(items).toEqual([]);
  expect(last).toEqual(FILES.map(() => ({ now: 'failed', why: double })));
  expect(addresses()).toEqual(['/items', '/items/1']);
});

it('goes on with the album of the first time if somebody chooses the same photographs again', async () => {
  answer(201, { id: 'new' });
  answer(200, {});
  const double: Sent = { outcome: 'double', item: 'old' };

  const { items, last, send } = await fates('album', [double, THERE, THERE, THERE]);

  expect(items).toEqual(['old']);
  expect(last).toEqual(FILES.map(() => ({ now: 'is there' })));
  expect(send.mock.calls.map(([file, { item }]) => [file.name, item])).toEqual([
    ['one.jpg', 'new'],
    ['one.jpg', 'old'],
    ['two.jpg', 'old'],
    ['three.jpg', 'old'],
  ]);
  expect(addresses()).toEqual(['/items', '/items/new']);
});

it.each(['stopped', 'unfinished'] as const)(
  'keeps the draft of a photograph that is %s, because the rest of it may still come',
  async (outcome) => {
    answer(201, { id: '1' });
    const { items, last } = await fates('album', [{ outcome }, { outcome }, { outcome }]);
    expect(items).toEqual([]);
    expect(last[0]).toEqual({ now: 'failed', why: { outcome } });
    expect(addresses()).toEqual(['/items']);
  },
);

it.each([
  [401, 'notYou'],
  [503, 'unfinished'],
])('says why if no item can be begun (%i)', async (status, outcome) => {
  answer(status, {});
  const { items, last, send } = await fates('album', []);
  expect(items).toEqual([]);
  expect(last).toEqual(FILES.map(() => ({ now: 'failed', why: { outcome } })));
  expect(send).not.toHaveBeenCalled();
});

it('begins nothing more after somebody has stopped it', async () => {
  const { items, last } = await fates('separate', [], AbortSignal.abort());
  expect(items).toEqual([]);
  expect(last).toEqual(FILES.map(() => ({ now: 'failed', why: { outcome: 'stopped' } })));
  expect(addresses()).toEqual([]);
});
