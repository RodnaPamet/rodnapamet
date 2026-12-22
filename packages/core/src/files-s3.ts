import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { checkedFolder, checkedKey, checkedType, FileExists, type FileStore } from './files.ts';

export interface S3Options {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** How long one attempt may take. There are three. */
  readonly milliseconds?: number;
}

/** Files in any storage that speaks the language of Amazon S3. */
export function s3Files({ bucket, milliseconds = 30_000, ...options }: S3Options): FileStore {
  const client = new S3Client({
    endpoint: options.endpoint,
    region: options.region,
    credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    forcePathStyle: true,
    maxAttempts: 3,
    requestHandler: {
      connectionTimeout: 5000,
      requestTimeout: milliseconds,
      // Without this it only writes a warning and goes on waiting.
      throwOnRequestTimeout: true,
      socketTimeout: milliseconds,
    },
    // We send a checksum of our own. The one that Amazon added later is unknown to other storages.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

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
    read: async (key) => {
      try {
        const found = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: checkedKey(key) }),
        );
        if (!found.Body || !found.ContentType) throw new Error('The storage sent half an answer.');
        return { bytes: await found.Body.transformToByteArray(), type: found.ContentType };
      } catch (error) {
        if (error instanceof NoSuchKey) return undefined;
        throw error;
      }
    },
    remove: async (key) => {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: checkedKey(key) }));
    },
    list: async function* (folder) {
      const asked = { Bucket: bucket, Prefix: checkedFolder(folder) };
      for await (const { Contents = [] } of paginateListObjectsV2({ client }, asked)) {
        for (const { Key } of Contents) if (Key !== undefined) yield Key;
      }
    },
  };
}

const statusOf = (error: unknown) =>
  error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
