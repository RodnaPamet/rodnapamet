import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { checkFile, finishFile, keyOf } from '../../src/archive/index.ts';
import { fileArchive } from './tools.ts';

const PHOTO = Buffer.from('a made-up photograph');
const { signal } = new AbortController();

/** A photograph that has arrived, and what the storage really holds of it. */
async function arrived(really = PHOTO) {
  const all = await fileArchive();
  const { id } = await all.announce(await all.draft(), PHOTO);
  await all.deliver(id, really, [1]);
  await finishFile(all.ana, id, all.tools);
  return { ...all, id };
}

it('says that a file is ready if every byte is the one that was announced', async () => {
  const { id, clock, tools, fileRow, stored } = await arrived();
  clock.advance(5000);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'ready', checked_at: clock.now() });
  expect(await stored(keyOf(id))).toEqual(PHOTO);
});

it('refuses a file of the same length with another byte, and takes it out of the storage', async () => {
  const other = Buffer.from(PHOTO).fill('x', 0, 1);
  const { id, tools, fileRow, stored } = await arrived(other);
  expect(await stored(keyOf(id))).toEqual(other);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'refused' });
  expect(await stored(keyOf(id))).toBeUndefined();
});

it('refuses a file that the storage has lost', async () => {
  const { id, quarantine, tools, fileRow } = await arrived();
  await quarantine.remove(keyOf(id));

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'refused' });
});

it('looks at a file once', async () => {
  const { id, clock, quarantine, tools, fileRow } = await arrived();
  await checkFile(id, { ...tools, signal });
  const before = await fileRow(id);
  clock.advance(5000);
  await quarantine.remove(keyOf(id));

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toEqual(before);
});

it('leaves alone what has not arrived and what is not there any more', async () => {
  const { draft, announce, tools, fileRow } = await fileArchive();
  const { id } = await announce(await draft(), PHOTO);

  await checkFile(id, { ...tools, signal });
  await checkFile(randomUUID(), { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'awaited' });
});

it('stops in the middle when the server has to go, and leaves everything as it was', async () => {
  const { id, tools, fileRow, stored } = await arrived();

  await expect(checkFile(id, { ...tools, signal: AbortSignal.abort() })).rejects.toThrow('aborted');

  expect(await fileRow(id)).toMatchObject({ state: 'arrived', checked_at: null });
  expect(await stored(keyOf(id))).toEqual(PHOTO);
});
