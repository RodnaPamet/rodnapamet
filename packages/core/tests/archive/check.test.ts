import { createHash, randomUUID } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { checkFile, finishFile, keptKey, keyOf, removeFile } from '../../src/archive/index.ts';
import { TEST_FILE } from '../../src/scanner.ts';
import { madeUpPhoto, testScanner } from '../../src/testing/index.ts';
import { asStream, fileArchive } from './tools.ts';

const PHOTO = madeUpPhoto();
const { signal } = new AbortController();

/** A photograph that has arrived, and what the storage really holds of it. */
async function arrived(really: Uint8Array = PHOTO, announced: Uint8Array = PHOTO) {
  const all = await fileArchive();
  const item = await all.draft();
  const { id } = await all.announce(item, announced);
  await all.deliver(id, really, [1]);
  await finishFile(all.ana, id, all.tools);
  return { ...all, id, item };
}

/** The same with a file that is exactly what was announced. */
const arrivedAs = (bytes: Uint8Array) => arrived(bytes, bytes);

it('says that a file is ready if every byte is the one that was announced', async () => {
  const { id, clock, tools, fileRow } = await arrived();
  clock.advance(5000);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({
    ...{ state: 'ready', fault: null, type: 'image/jpeg', checked_at: clock.now() },
  });
});

it('brings it to the originals as it was sent, with a sum that anybody can check', async () => {
  const { id, tools, files, fileRow, stored } = await arrived();

  await checkFile(id, { ...tools, signal });

  const original = await files.read(keptKey(id, 'original'));
  expect(original?.type).toBe('image/jpeg');
  expect(Buffer.from(original?.bytes ?? [])).toEqual(PHOTO);
  const checksum = createHash('sha256').update(PHOTO).digest();
  expect(await fileRow(id)).toMatchObject({ checksum });
  expect(await stored(keyOf(id))).toBeUndefined();
});

it('refuses a file of the same length with another byte, and takes it out of the storage', async () => {
  const other = Buffer.from(PHOTO).fill('x', 0, 1);
  const { id, tools, fileRow, stored } = await arrived(other);
  expect(await stored(keyOf(id))).toEqual(other);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'refused', fault: 'incomplete' });
  expect(await stored(keyOf(id))).toBeUndefined();
});

it('refuses a file that the storage has lost', async () => {
  const { id, quarantine, tools, fileRow } = await arrived();
  await quarantine.remove(keyOf(id));

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'refused', fault: 'incomplete' });
});

it.each([
  ['shorter', PHOTO.subarray(0, -1)],
  ['longer', Buffer.concat([PHOTO, PHOTO])],
  ['empty', Buffer.alloc(0)],
])('refuses a file that is %s than announced', async (_, really) => {
  const { id, quarantine, tools, fileRow } = await arrived();
  // The storage itself refuses a part of another length, so only a broken storage could bring this about.
  const read = () => Promise.resolve(asStream(really));

  await checkFile(id, { ...tools, signal, quarantine: { ...quarantine, read } });

  expect(await fileRow(id)).toMatchObject({ state: 'refused', fault: 'incomplete' });
});

it.each([
  ['wrong_type', 'a letter', Buffer.from('Мила бабо, пиша ти от Ловеч.')],
  ['wrong_type', 'a program', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(5000)])],
  ['wrong_type', 'a book', Buffer.from('%PDF-1.7\n')],
  ['film', 'a film', Buffer.from('0000001866747970717420200000020071742020', 'hex')],
  ['harmful', 'harmful', Buffer.concat([PHOTO, Buffer.alloc(9000), TEST_FILE])],
])('refuses as "%s" a photograph that is really %s', async (fault, _, bytes) => {
  const { id, tools, fileRow, stored } = await arrivedAs(bytes);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'refused', fault });
  expect(await stored(keyOf(id))).toBeUndefined();
});

it('writes down what a photograph really is, whatever its name says', async () => {
  const png = Buffer.concat([Buffer.from('89504E470D0A1A0A', 'hex'), Buffer.from('the rest')]);
  const { id, tools, fileRow } = await arrivedAs(png);

  await checkFile(id, { ...tools, signal });

  expect(await fileRow(id)).toMatchObject({ state: 'ready', type: 'image/png' });
});

it('shows the scanner only what is a photograph', async () => {
  const { id, tools } = await arrivedAs(Buffer.from('Мила бабо'));
  const isHarmful = vi.fn(testScanner.isHarmful);

  await checkFile(id, { ...tools, signal, scanner: { ...testScanner, isHarmful } });

  expect(isHarmful).not.toHaveBeenCalled();
});

it('takes no file for harmless when the scanner is asleep', async () => {
  const { id, tools, fileRow, stored } = await arrived();
  const isHarmful = () => Promise.reject(new Error('The scanner has not answered.'));

  const check = checkFile(id, { ...tools, signal, scanner: { ...testScanner, isHarmful } });

  await expect(check).rejects.toThrow('has not answered');
  expect(await fileRow(id)).toMatchObject({ state: 'arrived' });
  expect(await stored(keyOf(id))).toEqual(PHOTO);
});

it('makes the copies that the pages show, and writes down how large the picture is', async () => {
  const { id, tools, files, fileRow, kept } = await arrived();

  await checkFile(id, { ...tools, signal });

  expect(await kept(id)).toEqual(['medium', 'original', 'small']);
  expect(await files.read(keptKey(id, 'small'))).toMatchObject({ type: 'image/webp' });
  expect(await fileRow(id)).toMatchObject({ width: 900, height: 600, seconds: null, wave: null });
});

it('makes one copy of a recording, and writes down how long and how loud it is', async () => {
  const { ana, announce, deliver, draft, tools, fileRow, kept } = await fileArchive();
  const sound = Buffer.from('ID3\u0004 a made-up song');
  const { id } = await announce(await draft('audio'), sound, { type: 'audio/mpeg' });
  await deliver(id, sound, [1]);
  await finishFile(ana, id, tools);

  await checkFile(id, { ...tools, signal });

  expect(await kept(id)).toEqual(['original', 'sound']);
  expect(await fileRow(id)).toMatchObject({ width: null, seconds: 60, wave: Buffer.alloc(400) });
});

it.each(['broken', 'film', 'too_large'] as const)(
  'refuses as "%s" what nobody can convert, and keeps nothing of it',
  async (fault) => {
    const { id, tools, fileRow, stored, kept } = await arrived();
    const converters = { ...tools.converters, convert: () => Promise.resolve({ fault }) };

    await checkFile(id, { ...tools, signal, converters });

    expect(await fileRow(id)).toMatchObject({ state: 'refused', fault, width: null });
    expect(await stored(keyOf(id))).toBeUndefined();
    expect(await kept(id)).toEqual([]);
  },
);

it('takes everything away if somebody has taken out the file in the meantime', async () => {
  const { ana, id, tools, kept } = await arrived();
  const put: typeof tools.files.put = async (key, file) => {
    await tools.files.put(key, file);
    if (key.endsWith('small')) await removeFile(ana, id, tools);
  };

  await checkFile(id, { ...tools, signal, files: { ...tools.files, put } });

  expect(await kept(id)).toEqual([]);
});

it('is not content with a file that the storage did not take', async () => {
  const { id, tools, fileRow } = await arrived();
  const put = () => Promise.reject(new Error('The storage is full.'));

  const check = checkFile(id, { ...tools, signal, files: { ...tools.files, put } });

  await expect(check).rejects.toThrow('is full');
  expect(await fileRow(id)).toMatchObject({ state: 'arrived' });
});

it('leaves nothing behind on our own disk', async () => {
  const { id, tools } = await arrived();
  let place = '';
  const convert: typeof tools.converters.convert = async (task) => {
    place = task.folder;
    expect(await readFile(task.path)).toEqual(PHOTO);
    return tools.converters.convert(task);
  };

  await checkFile(id, { ...tools, signal, converters: { ...tools.converters, convert } });

  await expect(access(place)).rejects.toThrow('ENOENT');
});

it('tells the item of its file, once', async () => {
  const { id, item, tools, database } = await arrived();
  await checkFile(id, { ...tools, signal });
  await checkFile(id, { ...tools, signal });

  const { rows } = await database.admin.query(
    `SELECT aggregate_id FROM outbox WHERE name = 'archive_item.file_checked'`,
  );
  expect(rows).toEqual([{ aggregate_id: item }]);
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
