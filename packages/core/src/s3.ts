import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { measured } from '@rodnapamet/db';
import { signerOf, type Dialect } from './s3-dialect.ts';

export interface S3Options {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** How long one attempt may take. There are three. */
  readonly milliseconds?: number;
}

/**
 * Speaks to any storage that understands the language of Amazon S3. With a dialect it only hands in files, in
 * the words of that storage.
 */
export function s3Client(
  { milliseconds = 30_000, ...options }: S3Options,
  dialect?: Dialect,
): S3Client {
  const client = new S3Client({
    endpoint: options.endpoint,
    region: options.region,
    credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    forcePathStyle: true,
    ...(dialect && { signer: signerOf(dialect, options) }),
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
  client.middlewareStack.add((next) => (question) => measured('storage', () => next(question)), {
    // The last step, so a link that is only signed is not taken for a visit, and a second attempt is one.
    step: 'deserialize',
    name: 'measured',
  });
  return client;
}

export const statusOf = (error: unknown): number | undefined =>
  error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;

/** These say that a thing is not there. A bucket that is not there has another name, and is a mistake of ours. */
const GONE: readonly string[] = ['NoSuchKey', 'NoSuchUpload', 'NotFound'];

/** The answer of the storage, or nothing if what we ask about is not there. */
export async function unlessGone<T>(ask: () => Promise<T>): Promise<T | undefined> {
  try {
    return await ask();
  } catch (error) {
    if (error instanceof S3ServiceException && GONE.includes(error.name)) return undefined;
    throw error;
  }
}

/** Reads it twice, because the sum has to be there before the first byte. */
export async function contentIn(path: string) {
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
