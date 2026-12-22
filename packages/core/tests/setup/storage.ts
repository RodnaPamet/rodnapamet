import { randomBytes } from 'node:crypto';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import type { TestProject } from 'vitest/node';
import type { S3Options } from '../../src/files-s3.ts';
import { DEVELOPMENT } from '../../src/settings.ts';

declare module 'vitest' {
  interface ProvidedContext {
    storage: S3Options;
  }
}

/** Makes one bucket per run, in the storage that "pnpm files:start" serves. */
export default async function setup(project: TestProject) {
  const storage: S3Options = {
    endpoint: process.env['TEST_FILES_URL'] ?? DEVELOPMENT.FILES_URL,
    region: DEVELOPMENT.FILES_REGION,
    bucket: `test-${randomBytes(6).toString('hex')}`,
    accessKeyId: DEVELOPMENT.FILES_ACCESS_KEY_ID,
    secretAccessKey: DEVELOPMENT.FILES_SECRET_ACCESS_KEY,
  };
  const client = new S3Client({
    ...storage,
    credentials: storage,
    forcePathStyle: true,
    maxAttempts: 1,
  });
  try {
    await client.send(new CreateBucketCommand({ Bucket: storage.bucket }));
  } catch (error) {
    throw new Error('These tests need a file storage. Run "pnpm files:start".', { cause: error });
  }
  project.provide('storage', storage);
}
