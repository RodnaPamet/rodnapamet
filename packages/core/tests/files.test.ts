import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, inject, it, onTestFinished } from 'vitest';
import { s3Files } from '../src/files-s3.ts';
import { AMAZON } from '../src/s3-dialect.ts';
import { FileExists, type FileStore } from '../src/files.ts';
import { memoryFiles } from '../src/testing/index.ts';
import { answering } from './storage.ts';

const newKey = () => `originals/${randomUUID()}`;
const bytesOf = (text: string) => new TextEncoder().encode(text);
async function listed(files: FileStore, folder: string): Promise<string[]> {
  const keys = [];
  for await (const key of files.list(folder)) keys.push(key);
  return keys;
}
/** A file of ours that waits to be brought to the storage. */
async function onDisk(bytes: Uint8Array): Promise<string> {
  const path = join(await mkdtemp(join(tmpdir(), 'files-')), 'song');
  onTestFinished(() => rm(dirname(path), { recursive: true }));
  await writeFile(path, bytes);
  return path;
}

const { signal } = new AbortController();
const picture = { bytes: bytesOf('a picture'), type: 'image/jpeg' };

describe.each<[string, () => FileStore]>([
  ['files in memory', memoryFiles],
  ['files in S3', () => s3Files(inject('storage'))],
  // The storage checks what we sign ourselves, as Google's has to.
  ['files in S3, handed in with our own signature', () => s3Files(inject('storage'), AMAZON)],
])('%s', (_, open) => {
  it('gives back exactly what it was given', async () => {
    const files = open();
    const key = newKey();
    const bytes = new Uint8Array(randomBytes(3_000_000));
    await files.put(key, { bytes, type: 'audio/mp4' });

    const found = await files.read(key);

    expect(found?.type).toBe('audio/mp4');
    expect(Buffer.compare(found?.bytes ?? bytesOf(''), bytes)).toBe(0);
  });

  it('takes a file from our own disk as well, and does not replace anything with it', async () => {
    const [files, key] = [open(), newKey()];
    const bytes = randomBytes(3_000_000);
    const path = await onDisk(bytes);

    await files.put(key, { path, type: 'audio/mp4' });

    const found = await files.read(key);
    expect(found?.type).toBe('audio/mp4');
    expect(Buffer.compare(found?.bytes ?? bytesOf(''), bytes)).toBe(0);
    await expect(files.put(key, { path, type: 'audio/mp4' })).rejects.toThrow(FileExists);
  });

  it('keeps an empty file as an empty file', async () => {
    const files = open();
    const key = newKey();
    await files.put(key, { bytes: new Uint8Array(), type: 'text/plain' });

    expect(await files.read(key)).toEqual({ bytes: new Uint8Array(), type: 'text/plain' });
  });

  it('puts a file down on our own disk, but never over another one', async () => {
    const [files, key] = [open(), newKey()];
    const bytes = randomBytes(3_000_000);
    const other = await onDisk(bytesOf('another song'));
    const path = `${other}-of-ours`;
    await files.put(key, { bytes, type: 'audio/mp4' });

    expect(await files.save(key, path, signal)).toBe('done');

    expect(Buffer.compare(await readFile(path), bytes)).toBe(0);
    await expect(files.save(key, other, signal)).rejects.toMatchObject({ code: 'EEXIST' });
    expect(await readFile(other, 'utf8')).toBe('another song');
  });

  it('finds nothing where nothing is', async () => {
    expect(await open().read(newKey())).toBeUndefined();
    const path = `${await onDisk(bytesOf(''))}-of-ours`;
    expect(await open().save(newKey(), path, signal)).toBeUndefined();
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('never replaces a file', async () => {
    const files = open();
    const key = newKey();
    await files.put(key, picture);

    await expect(files.put(key, { ...picture, bytes: bytesOf('another') })).rejects.toThrow(
      FileExists,
    );
    expect(await files.read(key)).toEqual(picture);
  });

  it('lets only one of several win that come at the same moment', async () => {
    const files = open();
    const key = newKey();
    const texts = ['one', 'two', 'three', 'four', 'five'];

    const results = await Promise.allSettled(
      texts.map((text) => files.put(key, { bytes: bytesOf(text), type: 'text/plain' })),
    );

    const winners = texts.filter((_text, index) => results[index]?.status === 'fulfilled');
    expect(winners).toHaveLength(1);
    expect(new TextDecoder().decode((await files.read(key))?.bytes)).toBe(winners[0]);
  });

  it('removes a file, and does not mind if it is gone already', async () => {
    const files = open();
    const key = newKey();
    await files.put(key, picture);

    await files.remove(key);
    await files.remove(key);

    expect(await files.read(key)).toBeUndefined();
  });

  it('lists the files of one folder', async () => {
    const files = open();
    const folder = `gone/${randomUUID()}`;
    const inIt = ['a', 'b', 'deeper/c'].map((name) => `${folder}/${name}`);
    for (const key of [...inIt, `${folder}-too/d`]) await files.put(key, picture);

    expect((await listed(files, folder)).toSorted()).toEqual(inIt);
    expect(await listed(files, `gone/${randomUUID()}`)).toEqual([]);
  });

  it.each(['', '/gone', 'gone/', 'gone/../other'])('refuses the folder "%s"', async (folder) => {
    await expect(listed(open(), folder)).rejects.toThrow('A folder is made of');
  });

  it('is not changed by whoever holds the same bytes', async () => {
    const files = open();
    const key = newKey();
    const bytes = bytesOf('a picture');
    await files.put(key, { bytes, type: 'image/jpeg' });
    bytes.fill(0);
    (await files.read(key))?.bytes.fill(0);

    expect(await files.read(key)).toEqual(picture);
  });

  it.each(['', 'word', '/originals/a', 'originals/', 'originals//a', 'originals/../a'])(
    'refuses the key "%s"',
    async (key) => {
      const files = open();

      await expect(files.put(key, picture)).rejects.toThrow('A key is made of');
      await expect(files.read(key)).rejects.toThrow('A key is made of');
      await expect(files.remove(key)).rejects.toThrow('A key is made of');
    },
  );

  it('refuses a name from a phone as a key, without repeating it', async () => {
    const failed = open().put('originals/Баба Роси 1954.jpg', picture);

    await expect(failed).rejects.toThrow('A key is made of');
    await expect(failed).rejects.not.toThrow('Роси');
  });

  it.each(['', 'picture', 'image/jpeg\r\nX-Other: 1', 'text/html; charset=utf-8'])(
    'refuses the type "%s"',
    async (type) => {
      await expect(open().put(newKey(), { ...picture, type })).rejects.toThrow('type of file');
    },
  );
});

describe('files in S3', () => {
  it('does not take a refusal for a missing file', async () => {
    const files = s3Files({ ...inject('storage'), secretAccessKey: 'something else' });

    await expect(files.read(newKey())).rejects.toThrow();
    await expect(files.put(newKey(), picture)).rejects.not.toThrow(FileExists);
  });

  it('does not take a missing bucket for a missing file', async () => {
    const files = s3Files({ ...inject('storage'), bucket: 'nobody-made-this-one' });

    await expect(files.read(newKey())).rejects.toThrow();
  });

  it.each([
    ['our memory', async () => Promise.resolve({ bytes: new Uint8Array(3_000_000) })],
    ['our disk', async () => ({ path: await onDisk(Buffer.alloc(3_000_000)) })],
  ])('understands a storage that hangs up on a second file from %s', async (_, content) => {
    let puts = 0;
    // It has seen from the first lines that the file is there, and does not listen to the rest.
    const endpoint = await answering((request, response) => {
      if (request.method === 'HEAD') {
        response.writeHead(puts > 0 ? 200 : 404).end();
        return;
      }
      puts += 1;
      request.socket.destroy();
    });
    const file = { ...(await content()), type: 'audio/mp4' };

    const files = s3Files({ ...inject('storage'), endpoint });

    await expect(files.put(newKey(), file)).rejects.toThrow(FileExists);
    expect(puts).toBeGreaterThan(0);
  });

  it('says what went wrong if the storage is away altogether', async () => {
    const endpoint = await answering((request) => request.socket.destroy());
    const put = s3Files({ ...inject('storage'), endpoint }).put(newKey(), picture);
    await expect(put).rejects.not.toThrow(FileExists);
  });

  it('notices an answer that is not whole', async () => {
    const endpoint = await answering((_request, response) => response.end('bytes of what?'));

    const files = s3Files({ ...inject('storage'), endpoint });
    await expect(files.read(newKey())).rejects.toThrow('half an answer');
    await expect(files.save(newKey(), '/nowhere', signal)).rejects.toThrow('half an answer');
  });

  it('lists more files than the storage tells at once', async () => {
    const endpoint = await answering(({ url = '' }, response) => {
      const isSecond = url.includes('continuation-token=more');
      const next = isSecond ? '' : '<NextContinuationToken>more</NextContinuationToken>';
      response.setHeader('content-type', 'application/xml');
      response.end(
        `<ListBucketResult><IsTruncated>${!isSecond}</IsTruncated>${next}` +
          `<Contents><Key>gone/${isSecond ? 'b' : 'a'}</Key></Contents></ListBucketResult>`,
      );
    });
    const files = s3Files({ ...inject('storage'), endpoint });

    expect(await listed(files, 'gone')).toEqual(['gone/a', 'gone/b']);
  });

  it('does not mind if a storage says that there was nothing to remove', async () => {
    const endpoint = await answering((_request, response) => {
      response.writeHead(404, { 'content-type': 'application/xml' });
      response.end('<Error><Code>NoSuchKey</Code></Error>');
    });

    await expect(
      s3Files({ ...inject('storage'), endpoint }).remove(newKey()),
    ).resolves.toBeUndefined();
  });

  it('gives up on a storage that does not answer', async () => {
    const endpoint = await answering(() => undefined);
    const files = s3Files({ ...inject('storage'), endpoint, milliseconds: 50 });

    await expect(files.read(newKey())).rejects.toThrow();
  });

  it('sends a checksum, so that damage on the way is noticed', async () => {
    const seen: unknown[] = [];
    const endpoint = await answering((request, response) => {
      seen.push(request.headers['x-amz-checksum-sha256']);
      request.resume().on('end', () => response.end());
    });

    await s3Files({ ...inject('storage'), endpoint }).put(newKey(), picture);

    // From: printf 'a picture' | openssl dgst -sha256 -binary | base64
    expect(seen).toEqual(['krL6WAKJWDF+QIvYTs+nD17jWxIZkdvCMsSdFmNTcIs=']);
  });
});
