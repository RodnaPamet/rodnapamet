import { PutObjectCommand } from '@aws-sdk/client-s3';
import type { IncomingHttpHeaders } from 'node:http';
import { describe, expect, it } from 'vitest';
import { s3Files } from '../src/files-s3.ts';
import { FileExists } from '../src/files.ts';
import { s3Quarantine } from '../src/quarantine-s3.ts';
import { dialectOf, GOOGLE, signerOf } from '../src/s3-dialect.ts';
import { s3Client } from '../src/s3.ts';
import { answering } from './storage.ts';

const KEYS = {
  ...{ region: 'europe-west1', bucket: 'files' },
  ...{ accessKeyId: 'GOOG1EMADEUP', secretAccessKey: 'made-up secret' },
};
const picture = { bytes: new TextEncoder().encode('a picture'), type: 'image/jpeg' };
const SUM = '92b2fa58028958317e408bd84ecfa70f5ee35b121991dbc232c49d166353708b';

interface Asked {
  readonly what: string;
  readonly headers: IncomingHttpHeaders;
}

/** A storage that writes down what it is asked, and gives one answer after another. The last one counts for the rest. */
async function storage(...answers: readonly [number, ...number[]]) {
  const asked: Asked[] = [];
  const endpoint = await answering((request, response) => {
    asked.push({ what: `${request.method ?? ''} ${request.url ?? ''}`, headers: request.headers });
    const status = answers[asked.length - 1] ?? answers.at(-1) ?? 200;
    request.resume().on('end', () => response.writeHead(status).end());
  });
  return { asked, options: { ...KEYS, endpoint } };
}

describe('handing in a file at Google', () => {
  it('asks in its own words not to replace anything, with the sum of what arrives', async () => {
    const { asked, options } = await storage(200);

    await s3Files(options, GOOGLE).put('originals/a', picture);

    expect(asked).toHaveLength(1);
    const [{ what, headers } = { what: '', headers: {} }] = asked;
    expect(what).toBe('PUT /files/originals/a');
    expect(headers).toMatchObject({
      ...{ 'content-type': 'image/jpeg', 'content-length': '9' },
      ...{ 'x-goog-if-generation-match': '0', 'x-goog-content-sha256': SUM },
      authorization: expect.stringMatching(
        /^GOOG4-HMAC-SHA256 Credential=GOOG1EMADEUP\/\d{8}\/europe-west1\/storage\/goog4_request, /,
      ) as string,
    });
    // Google refuses a file that speaks both languages.
    expect(Object.keys(headers).filter((name) => name.startsWith('x-amz'))).toEqual([]);
  });

  it('hears that the file is there already', async () => {
    const { options } = await storage(412);

    await expect(s3Files(options, GOOGLE).put('originals/a', picture)).rejects.toThrow(FileExists);
  });

  it('signs again when it has to try again', async () => {
    const { asked, options } = await storage(503, 200);

    await s3Files(options, GOOGLE).put('originals/a', picture);

    expect(asked.map(({ headers }) => headers['x-goog-content-sha256'])).toEqual([SUM, SUM]);
  });

  it('asks for everything else in the words of Amazon, which Google knows', async () => {
    const { asked, options } = await storage(204);

    await s3Files(options, GOOGLE).remove('originals/a');

    expect(asked[0]?.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 /);
  });

  it('signs as Google describes it', async () => {
    const { headers } = await signerOf(GOOGLE, KEYS).sign(
      {
        ...{ method: 'PUT', protocol: 'https:', hostname: 'storage.googleapis.com' },
        ...{ path: '/files/originals/a', query: { 'x-id': 'PutObject' } },
        headers: {
          ...{
            host: 'storage.googleapis.com',
            'content-type': 'image/jpeg',
            'content-length': '9',
          },
          ...{ 'if-none-match': '*', 'x-amz-user-agent': 'aws-sdk-js' },
          'x-amz-checksum-sha256': Buffer.from(SUM, 'hex').toString('base64'),
        },
      },
      { signingDate: '2027-03-01T08:00:00Z' },
    );

    // Computed by another program, written from Google's description and not from ours.
    const signature = 'd285d5d505b7531bc73d09ed72923e84ab5e01117dc7f19b41d1afc736504ea9';
    expect(headers['authorization']?.split('Signature=')[1]).toBe(signature);
  });

  it('hands in nothing without its sum', async () => {
    const { asked, options } = await storage(200);
    const wish = new PutObjectCommand({ Bucket: 'files', Key: 'originals/a', Body: 'a picture' });

    await expect(s3Client(options, GOOGLE).send(wish)).rejects.toThrow('with its sum');
    expect(asked).toEqual([]);
  });
});

it('speaks Google only to Google', () => {
  expect(dialectOf('https://storage.googleapis.com')).toBe(GOOGLE);
  expect(dialectOf('http://127.0.0.1:54330')).toBeUndefined();
  expect(dialectOf('https://storage.googleapis.com.example.org')).toBeUndefined();
});

it('can open a quarantine at Google', () => {
  expect(s3Quarantine({ ...KEYS, endpoint: 'https://storage.googleapis.com' })).toBeDefined();
});
