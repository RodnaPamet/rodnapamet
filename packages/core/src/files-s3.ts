import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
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

  return {
    put: async (key, { bytes, type }) => {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: checkedKey(key),
        Body: bytes,
        ContentType: checkedType(type),
        // The storage compares this with what arrived.
        ChecksumSHA256: createHash('sha256').update(bytes).digest('base64'),
        // Only if there is nothing under this key.
        IfNoneMatch: '*',
      });
      try {
        await client.send(command);
      } catch (error) {
        throw statusOf(error) === 412 ? new FileExists() : error;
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
