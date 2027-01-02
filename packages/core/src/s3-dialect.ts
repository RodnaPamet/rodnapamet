import type { S3Client } from '@aws-sdk/client-s3';
import { createHash, createHmac } from 'node:crypto';

/**
 * How a storage wants a new file to be handed in. Google's reads Amazon's words, but passes over two of them
 * without a word: "only if there is nothing under this key", and the sum that it should compare with what
 * arrives. It knows both in words of its own, and those belong to a signature of its own: ADR 0037.
 */
export interface Dialect {
  readonly algorithm: string;
  /** Stands before the secret. */
  readonly secret: string;
  readonly service: string;
  readonly end: string;
  /** How its own headers begin. */
  readonly header: string;
  readonly onlyNew: readonly [name: string, value: string];
}

export const AMAZON: Dialect = {
  ...{ algorithm: 'AWS4-HMAC-SHA256', secret: 'AWS4', service: 's3', end: 'aws4_request' },
  ...{ header: 'x-amz', onlyNew: ['if-none-match', '*'] },
};
export const GOOGLE: Dialect = {
  ...{ algorithm: 'GOOG4-HMAC-SHA256', secret: 'GOOG4', service: 'storage', end: 'goog4_request' },
  ...{ header: 'x-goog', onlyNew: ['x-goog-if-generation-match', '0'] },
};

/** Nothing if the storage wants nothing of its own, which goes for every one but Google's. */
export const dialectOf = (endpoint: string): Dialect | undefined =>
  new URL(endpoint).hostname === 'storage.googleapis.com' ? GOOGLE : undefined;

interface Keys {
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}
type Signer = Awaited<ReturnType<S3Client['config']['signer']>>;

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const keyed = (key: string | Buffer, text: string) =>
  createHmac('sha256', key).update(text).digest();

/** Signs a file that is handed in, with the words of this storage in place of those that Amazon's library wrote. */
export const signerOf = (dialect: Dialect, keys: Keys): Signer => ({
  sign: (request, { signingDate = new Date() } = {}) => {
    const moment = new Date(signingDate).toISOString().replaceAll(/[-:]|\.\d+/g, '');
    const { host = '', 'content-type': type = '', 'content-length': length = '' } = request.headers;
    const sum = request.headers['x-amz-checksum-sha256'];
    if (sum === undefined) throw new Error('A file is handed in with its sum.');
    const headers: Record<string, string> = {
      ...{ host, 'content-type': type, 'content-length': length },
      // The storage compares it with what arrives.
      [`${dialect.header}-content-sha256`]: Buffer.from(sum, 'base64').toString('hex'),
      [`${dialect.header}-date`]: moment,
      ...('if-none-match' in request.headers && Object.fromEntries([dialect.onlyNew])),
    };
    const names = Object.keys(headers).toSorted();
    const asked = [
      ...[request.method, request.path, ''],
      ...names.map((name) => `${name}:${headers[name] ?? ''}`),
      ...['', names.join(';'), headers[`${dialect.header}-content-sha256`]],
    ].join('\n');
    const scope = [moment.slice(0, 8), keys.region, dialect.service, dialect.end];
    const key = scope.reduce<string | Buffer>(keyed, `${dialect.secret}${keys.secretAccessKey}`);
    const text = [dialect.algorithm, moment, scope.join('/'), hash(asked)].join('\n');
    const signature = keyed(key, text).toString('hex');
    const credential = `${keys.accessKeyId}/${scope.join('/')}`;
    const authorization = `${dialect.algorithm} Credential=${credential}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
    // A new one: the library signs the first one again when it has to try again.
    return Promise.resolve({ ...request, query: {}, headers: { ...headers, authorization } });
  },
});
