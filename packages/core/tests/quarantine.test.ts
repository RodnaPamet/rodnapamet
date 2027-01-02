import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { partsOf, type Part } from '@rodnapamet/domain';
import { describe, expect, inject, it } from 'vitest';
import { s3Quarantine } from '../src/quarantine-s3.ts';
import { INCOMING, type Quarantine } from '../src/quarantine.ts';
import { memoryQuarantine } from '../src/testing/index.ts';
import { answering } from './storage.ts';

type Send = (address: string, bytes: Uint8Array) => Promise<number>;

/** What a browser does. It writes the length of the content itself. */
const overTheLine: Send = async (address, bytes) =>
  (await fetch(address, { method: 'PUT', body: Uint8Array.from(bytes) })).status;

const contentOf = async (quarantine: Quarantine, key: string) =>
  all((await quarantine.read(key)) ?? expect.fail('there is no file'));
const newKey = () => `${INCOMING}/${randomUUID()}`;
const FIVE_MEGABYTES = 5 * 1024 * 1024;
const long = new Uint8Array(randomBytes(FIVE_MEGABYTES + 3));

async function all<T>(things: AsyncIterable<T>): Promise<readonly T[]> {
  const found = [];
  for await (const thing of things) found.push(thing);
  return found;
}

describe.each<[string, () => { quarantine: Quarantine; send: Send }]>([
  [
    'a quarantine in memory',
    () => {
      const quarantine = memoryQuarantine();
      return { quarantine, send: quarantine.receive };
    },
  ],
  [
    'a quarantine in S3',
    () => ({ quarantine: s3Quarantine(inject('storage')), send: overTheLine }),
  ],
])('%s', (_, open) => {
  /** Begins a file and sends some of its parts. */
  async function sent(file: Uint8Array, parts: readonly Part[], { quarantine, send } = open()) {
    const key = newKey();
    const upload = { key, id: await quarantine.begin(key, 'image/jpeg') };
    for (const part of parts) {
      const address = await quarantine.address(upload, part);
      const from = (part.number - 1) * FIVE_MEGABYTES;
      expect(await send(address, file.slice(from, from + part.size))).toBe(200);
    }
    return { quarantine, send, key, upload };
  }

  it('makes one file of parts that came in any order', async () => {
    const parts = partsOf(long.length, FIVE_MEGABYTES);
    const { quarantine, key, upload } = await sent(long, [...parts].reverse());

    const there = (await quarantine.parts(upload)) ?? [];
    expect(there).toMatchObject(parts);
    expect(await quarantine.size(key)).toBeUndefined();
    await quarantine.finish(upload, there);

    expect(await quarantine.size(key)).toBe(long.length);
    const file = Buffer.concat(await contentOf(quarantine, key));
    expect(Buffer.compare(file, long)).toBe(0);
    expect(await quarantine.parts(upload)).toBeUndefined();
  });

  it('takes a file of ours in one piece, and takes it again', async () => {
    const { quarantine } = open();
    const key = newKey();
    const folder = await mkdtemp(path.join(tmpdir(), 'rodnapamet-'));
    for (const [name, bytes] of [
      ['half', long.subarray(0, 9)],
      ['whole', long],
    ] as const) {
      const there = path.join(folder, name);
      await writeFile(there, bytes);
      await quarantine.put(key, { path: there, type: 'video/mp4' });
      expect(await quarantine.size(key)).toBe(bytes.length);
    }
    const file = Buffer.concat(await contentOf(quarantine, key));
    expect(Buffer.compare(file, long)).toBe(0);
    await rm(folder, { recursive: true });
  });

  it('takes a part again', async () => {
    const file = new TextEncoder().encode('a picture');
    const [part = expect.fail()] = partsOf(file.length);
    const { quarantine, send, key, upload } = await sent(new TextEncoder().encode('a pistute'), [
      part,
    ]);
    expect(await send(await quarantine.address(upload, part), file)).toBe(200);

    await quarantine.finish(upload, (await quarantine.parts(upload)) ?? []);

    expect(Buffer.concat(await contentOf(quarantine, key))).toEqual(Buffer.from(file));
  });

  it('refuses a part that is longer or shorter than was said', async () => {
    const { quarantine, send, upload } = await sent(long, []);
    const address = await quarantine.address(upload, { number: 1, size: 10 });

    expect(await send(address, long.slice(0, 11))).toBe(403);
    expect(await send(address, long.slice(0, 9))).toBe(403);
    expect(await quarantine.parts(upload)).toEqual([]);
  });

  it('can be told twice to finish, to give up and to remove', async () => {
    const { quarantine, key, upload } = await sent(long, [{ number: 1, size: 10 }]);
    const there = (await quarantine.parts(upload)) ?? [];

    await quarantine.finish(upload, there);
    await quarantine.finish(upload, there);
    await quarantine.giveUp(upload);
    expect(await quarantine.size(key)).toBe(10);

    await quarantine.remove(key);
    await quarantine.remove(key);
    expect(await quarantine.size(key)).toBeUndefined();
    expect(await quarantine.read(key)).toBeUndefined();
  });

  it('forgets the parts of a file that is given up', async () => {
    const { quarantine, key, upload } = await sent(long, [{ number: 1, size: 10 }]);
    const there = (await quarantine.parts(upload)) ?? [];

    await quarantine.giveUp(upload);

    expect(await quarantine.parts(upload)).toBeUndefined();
    await quarantine.finish(upload, there);
    expect(await quarantine.size(key)).toBeUndefined();
  });

  it('tells what waits in it, and since when', async () => {
    const tools = open();
    const one = await sent(long, [{ number: 1, size: 10 }], tools);
    const other = await sent(long, [{ number: 1, size: 10 }], tools);
    await tools.quarantine.finish(other.upload, (await tools.quarantine.parts(other.upload)) ?? []);

    const unfinished = await all(tools.quarantine.unfinished());
    const finished = await all(tools.quarantine.finished());

    const waiting = unfinished.find(({ key }) => key === one.key);
    expect(waiting).toMatchObject(one.upload);
    const file = finished.find(({ key }) => key === other.key);
    for (const since of [waiting?.since, file?.since]) {
      expect(Math.abs((since?.getTime() ?? 0) - Date.now())).toBeLessThan(60_000);
    }
    expect(unfinished.map(({ key }) => key)).not.toContain(other.key);
    expect(finished.map(({ key }) => key)).not.toContain(one.key);
  });

  it('refuses keys and types that we do not make ourselves', async () => {
    const { quarantine } = open();
    await expect(quarantine.begin('Баба.jpg', 'image/jpeg')).rejects.toThrow('A key is made');
    await expect(quarantine.begin(newKey(), 'a picture')).rejects.toThrow('not a type');
  });
});

describe('a quarantine in S3', () => {
  it('does not take a missing bucket for a missing file', async () => {
    const quarantine = s3Quarantine({ ...inject('storage'), bucket: 'nobody-made-this-one' });

    await expect(quarantine.read(newKey())).rejects.toThrow();
    await expect(quarantine.parts({ key: newKey(), id: randomUUID() })).rejects.toThrow();
  });

  it('notices an answer that is not whole', async () => {
    const endpoint = await answering((_request, response) => {
      response.setHeader('content-type', 'application/xml');
      response.end('<InitiateMultipartUploadResult></InitiateMultipartUploadResult>');
    });

    await expect(
      s3Quarantine({ ...inject('storage'), endpoint }).begin(newKey(), 'image/png'),
    ).rejects.toThrow('half an answer');
  });

  it('tells of more unfinished files than the storage does at once', async () => {
    const asked: string[] = [];
    const endpoint = await answering(({ url = '' }, response) => {
      asked.push(url);
      const isSecond = url.includes('key-marker=incoming%2Fa&');
      const next =
        '<NextKeyMarker>incoming/a</NextKeyMarker><NextUploadIdMarker>1</NextUploadIdMarker>';
      response.setHeader('content-type', 'application/xml');
      response.end(
        `<ListMultipartUploadsResult><IsTruncated>${!isSecond}</IsTruncated>${isSecond ? '' : next}` +
          `<Upload><Key>incoming/${isSecond ? 'b' : 'a'}</Key><UploadId>1</UploadId>` +
          '<Initiated>2026-12-25T10:00:00.000Z</Initiated></Upload></ListMultipartUploadsResult>',
      );
    });

    const found = await all(s3Quarantine({ ...inject('storage'), endpoint }).unfinished());

    const since = new Date('2026-12-25T10:00:00Z');
    expect(found).toEqual([
      { key: 'incoming/a', id: '1', since },
      { key: 'incoming/b', id: '1', since },
    ]);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('upload-id-marker=1');
  });

  it('gives addresses that say how long they can be used and how long the part is', async () => {
    const quarantine = s3Quarantine(inject('storage'));
    const upload = { key: newKey(), id: randomUUID() };

    const address = await quarantine.address(upload, { number: 7, size: 10 });

    const said = Object.fromEntries(new URL(address).searchParams);
    expect(said).toMatchObject({
      'X-Amz-Expires': '3600',
      'X-Amz-SignedHeaders': 'content-length;host',
      partNumber: '7',
      uploadId: upload.id,
    });
    // A browser would have to send these too, and not every storage knows them.
    expect(address).not.toMatch(/checksum|sdk/iu);
  });
});
