import { exportJWK, jwtVerify, SignJWT, type JWK } from 'jose';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import type { ProviderKeys } from '../providers.ts';

const HOUR_SECONDS = 3600;
const APPLE = 'https://appleid.apple.com';
const ISSUERS: Readonly<Record<string, string>> = {
  'accounts.google.com': 'https://accounts.google.com',
  'appleid.apple.com': APPLE,
};

/** What Google and Apple say about somebody. Whatever stands here takes the place of the usual. */
export type Said = Readonly<Record<string, unknown>>;

interface Permission {
  readonly question: URLSearchParams;
  readonly issuer: string;
  readonly said: Said;
}

/** The keys that we would have from both. They are new in every run. */
export function testProviderKeys() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const keys = {
    google: { clientId: 'site.google.test', clientSecret: randomBytes(16).toString('hex') },
    apple: { clientId: 'test.site', teamId: 'TEAM123456', keyId: 'KEY1234567', privateKey },
  } satisfies ProviderKeys;
  return { keys, appleKnows: publicKey };
}

/** The same keys as the server gets them. */
export const asSettings = ({ google, apple }: ReturnType<typeof testProviderKeys>['keys']) => {
  const { clientId, teamId, keyId, privateKey } = apple;
  const key = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
  return {
    GOOGLE_SIGN_IN: `${google.clientId} ${google.clientSecret}`,
    APPLE_SIGN_IN: `${clientId} ${teamId} ${keyId} ${key}`,
  };
};

/**
 * Google and Apple of one test, who check what the real ones check. Nobody has to sign in there:
 * "agree" is somebody who has done so, and answers what the browser would bring back.
 */
export async function testProviders(now: () => Date) {
  const { keys, appleKnows } = testProviderKeys();
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const signing: JWK = { ...(await exportJWK(publicKey)), kid: 'first', alg: 'RS256' };
  const permissions = new Map<string, Permission>();
  const asked: string[] = [];

  const agree = (address: string, said: Said) => {
    const { hostname, searchParams } = new URL(address);
    const code = randomBytes(8).toString('hex');
    permissions.set(code, { question: searchParams, issuer: ISSUERS[hostname] ?? '', said });
    return { code, state: searchParams.get('state') ?? '' };
  };

  const isUs = async (form: URLSearchParams, { question, issuer }: Permission) => {
    const secret = form.get('client_secret') ?? '';
    if (issuer === APPLE) {
      const { clientId: subject, teamId } = keys.apple;
      const claims = { issuer: teamId, subject, audience: APPLE, currentDate: now() };
      const { protectedHeader } = await jwtVerify(secret, appleKnows, claims);
      return protectedHeader.kid === keys.apple.keyId;
    }
    const verifier = createHash('sha256').update(form.get('code_verifier') ?? '');
    return (
      secret === keys.google.clientSecret &&
      question.get('code_challenge') === verifier.digest('base64url')
    );
  };

  const exchange = async (form: URLSearchParams): Promise<Response> => {
    const code = form.get('code') ?? '';
    const permission = permissions.get(code);
    permissions.delete(code);
    const isSame = (name: string) => permission?.question.get(name) === form.get(name);
    if (!permission || !isSame('redirect_uri') || !isSame('client_id')) {
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    }
    if (!(await isUs(form, permission))) {
      return Response.json({ error: 'invalid_client' }, { status: 401 });
    }
    const issuedAt = Math.floor(now().getTime() / 1000);
    const { question, issuer, said } = permission;
    const idToken = await new SignJWT({
      iss: issuer,
      aud: question.get('client_id') ?? '',
      nonce: question.get('nonce'),
      iat: issuedAt,
      exp: issuedAt + HOUR_SECONDS,
      ...said,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'first' })
      .sign(privateKey);
    return Response.json({ id_token: idToken, access_token: 'not needed' });
  };

  const fetch = async (to: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const address = String(to instanceof Request ? to.url : to);
    asked.push(address);
    if (init?.method === 'POST') return exchange(new URLSearchParams(init.body as URLSearchParams));
    return Response.json({ keys: [signing] });
  };

  return { keys, fetch, agree, /** Which addresses were asked for, in their order. */ asked };
}
