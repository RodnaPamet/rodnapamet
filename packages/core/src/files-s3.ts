import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { checkedFolder, checkedKey, checkedType, FileExists, type FileStore } from './files.ts';
import { s3Client, statusOf, unlessGone, type S3Options } from './s3.ts';

export type { S3Options } from './s3.ts';

/** Files in any storage that speaks the language of Amazon S3. */
export function s3Files(options: S3Options): FileStore {
  const client = s3Client(options);
  const { bucket } = options;

  /** Whoever cannot be asked does not have it. */
  const isThere = (key: string): Promise<boolean> =>
    client.send(new HeadObjectCommand({ Bucket: bucket, Key: checkedKey(key) })).then(
      () => true,
      () => false,
    );

  return {
    put: async (key, file) => {
      const target = {
        ...{ Bucket: bucket, Key: checkedKey(key), ContentType: checkedType(file.type) },
        // Only if there is nothing under this key.
        IfNoneMatch: '*',
      };
      const content = 'bytes' in file ? contentOf(file.bytes) : await contentIn(file.path);
      try {
        await client.send(new PutObjectCommand({ ...target, ...content }));
      } catch (error) {
        // A storage may hang up in the middle of a file that it has already, and then its answer is lost.
        if (statusOf(error) === 412 || (await isThere(key))) throw new FileExists();
        throw error;
      }
    },
    read: (key) =>
      unlessGone(async () => {
        const found = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: checkedKey(key) }),
        );
        if (!found.Body || !found.ContentType) throw new Error('The storage sent half an answer.');
        return { bytes: await found.Body.transformToByteArray(), type: found.ContentType };
      }),
    remove: async (key) => {
      const gone = new DeleteObjectCommand({ Bucket: bucket, Key: checkedKey(key) });
      // Amazon does not mind if there is no such file, Google does.
      await unlessGone(() => client.send(gone));
    },
    list: async function* (folder) {
      const asked = { Bucket: bucket, Prefix: checkedFolder(folder) };
      for await (const { Contents = [] } of paginateListObjectsV2({ client }, asked)) {
        for (const { Key } of Contents) if (Key !== undefined) yield Key;
      }
    },
  };
}

/** With its sum, which the storage compares with what arrived. */
const contentOf = (bytes: Uint8Array) => ({
  Body: bytes,
  ChecksumSHA256: createHash('sha256').update(bytes).digest('base64'),
});

/** Reads it twice, because the sum has to be there before the first byte. */
async function contentIn(path: string) {
  const sum = createHash('sha256');
  let size = 0;
  for await (const piece of createReadStream(path) as AsyncIterable<Buffer>) {
    sum.update(piece);
    size += piece.length;
  }
  return {
    ...{ Body: createReadStream(path), ContentLength: size },
    ChecksumSHA256: sum.digest('base64'),
  };
}
