import { Refusal } from '@rodnapamet/contracts';
import { createRemoteJWKSet, customFetch, jwtVerify, SignJWT } from 'jose';
import { createHash, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import type { Visit } from './accounts/tokens.ts';
import type { Clock } from './clock.ts';

/** Google and Apple, who tell us that somebody has signed in there. */
export interface Providers {
  /** Where the browser goes to sign in. */
  readonly addressToGo: (visit: Visit) => string;
  /** Who has signed in. The code is what the browser has brought back, and works once. */
  readonly profileFor: (visit: Visit, code: string) => Promise<Profile>;
}

/** All that we ask of them. Names and pictures stay there. */
export interface Profile {
  /** The number of this person at this provider. It stays when the address changes. */
  readonly subject: string;
  readonly email: string | undefined;
  /**
   * Whether the provider runs this mailbox, so that nobody else can have it. Otherwise it only says
   * that the address belonged to the profile at some time. By now it may belong to somebody else.
   */
  readonly hasMailbox: boolean;
}

export interface GoogleKeys {
  readonly clientId: string;
  readonly clientSecret: string;
}

export interface AppleKeys {
  readonly clientId: string;
  readonly teamId: string;
  readonly keyId: string;
  readonly privateKey: KeyObject;
}

/** Nobody can sign in with a provider whose keys are missing. */
export interface ProviderKeys {
  readonly google?: GoogleKeys | undefined;
  readonly apple?: AppleKeys | undefined;
}

export interface ProviderOptions {
  readonly keys: ProviderKeys;
  /** Our address to which they send the browser back. They compare it letter by letter. */
  readonly returnTo: string;
  readonly clock: Clock;
  /** Only a test gives another one. */
  readonly fetch?: typeof globalThis.fetch;
}

const TIMEOUT = 10_000;
/** So much may our clock and theirs differ. */
const SECONDS_APART = 60;
/** For which Apple believes that it is us. */
const PROOF_SECONDS = 300;

/** The last is of the addresses that Apple makes for whoever does not want to give their own. */
const APPLE_DOMAINS = ['icloud.com', 'me.com', 'mac.com', 'privaterelay.appleid.com'];

/** Apple writes "true" as a word at times. */
const yesOrNo = z.union([z.boolean(), z.stringbool({ truthy: ['true'], falsy: ['false'] })]);
const claims = z.object({
  sub: z.string().min(1).max(255),
  nonce: z.string(),
  azp: z.string().optional(),
  email: z.string().optional(),
  email_verified: yesOrNo.default(false),
  /** Of a company or a school whose mail Google runs. */
  hd: z.string().optional(),
});
type Claims = z.output<typeof claims>;

type Words = Readonly<Record<string, string>>;

/** What is different between the two. */
interface Provider {
  readonly clientId: string;
  readonly issuer: string | string[];
  readonly signIn: string;
  readonly exchange: string;
  readonly keys: string;
  /** Whether a mailbox at this domain is theirs. */
  readonly runs: (domain: string, { hd }: Claims) => boolean;
  readonly question: (visit: Visit) => Words;
  /** That it is us who exchange the code. */
  readonly proof: (visit: Visit) => Words | Promise<Words>;
}

const google = ({ clientId, clientSecret }: GoogleKeys): Provider => ({
  clientId,
  // Their documentation names both.
  issuer: ['https://accounts.google.com', 'accounts.google.com'],
  signIn: 'https://accounts.google.com/o/oauth2/v2/auth',
  exchange: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
  runs: (domain, { hd }) => domain === 'gmail.com' || hd !== undefined,
  question: ({ verifier }) => ({
    scope: 'openid email',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }),
  proof: ({ verifier }) => ({ client_secret: clientSecret, code_verifier: verifier }),
});

const apple = ({ clientId, teamId, keyId, privateKey }: AppleKeys, clock: Clock): Provider => {
  const issuer = 'https://appleid.apple.com';
  return {
    clientId,
    issuer,
    signIn: `${issuer}/auth/authorize`,
    exchange: `${issuer}/auth/token`,
    keys: `${issuer}/auth/keys`,
    runs: (domain) => APPLE_DOMAINS.includes(domain),
    question: () => ({ scope: 'email' }),
    proof: async () => {
      const now = Math.floor(clock.now().getTime() / 1000);
      const secret = await new SignJWT()
        .setProtectedHeader({ alg: 'ES256', kid: keyId })
        .setIssuer(teamId)
        .setSubject(clientId)
        .setAudience(issuer)
        .setIssuedAt(now)
        .setExpirationTime(now + PROOF_SECONDS)
        .sign(privateKey);
      return { client_secret: secret };
    },
  };
};

export function openProviders(options: ProviderOptions): Providers {
  const { keys, returnTo, clock, fetch = globalThis.fetch } = options;

  /** Trouble on the way or on their side is not the fault of whoever signs in. */
  const ask = async (address: string, question: RequestInit): Promise<Response> => {
    const answer = await fetch(address, {
      ...question,
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT),
    }).catch(() => undefined);
    if (!answer || answer.status >= 500) throw new Refusal('unavailable');
    return answer;
  };
  const open = (provider: Provider) => ({
    ...provider,
    // Kept for ten minutes, and asked for again when an answer is signed with a new one.
    signedWith: createRemoteJWKSet(new URL(provider.keys), {
      [customFetch]: (address, { headers }) => ask(address, { headers }),
    }),
  });
  const opened = {
    google: keys.google && open(google(keys.google)),
    apple: keys.apple && open(apple(keys.apple, clock)),
  };
  const providerOf = ({ provider }: Visit) => {
    const found = opened[provider];
    if (!found) throw new Refusal('unavailable');
    return found;
  };

  /** What they have signed. It comes straight from them, and is checked as if it did not. */
  const exchange = async (visit: Visit, code: string): Promise<string> => {
    const { clientId, exchange: address, proof } = providerOf(visit);
    const answer = await ask(address, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: returnTo,
        client_id: clientId,
        ...(await proof(visit)),
      }),
    });
    const said: unknown = await answer.json().catch(() => undefined);
    if (answer.ok) return z.object({ id_token: z.string() }).parse(said).id_token;
    const problem = z.object({ error: z.string().regex(/^[a-z_]{1,40}$/u) }).safeParse(said);
    // The code is too old or used, as when somebody loads the page again.
    if (problem.data?.error === 'invalid_grant') throw new Refusal('not_found');
    throw new ExchangeError(visit.provider, problem.data?.error ?? String(answer.status));
  };

  const read = async (visit: Visit, token: string): Promise<Claims> => {
    const { issuer, clientId, signedWith } = providerOf(visit);
    const { payload } = await jwtVerify(token, signedWith, {
      algorithms: ['RS256'],
      issuer,
      audience: clientId,
      requiredClaims: ['exp', 'iat'],
      clockTolerance: SECONDS_APART,
      currentDate: clock.now(),
    });
    const said = claims.parse(payload);
    const isForUs = (said.azp ?? clientId) === clientId && !Array.isArray(payload.aud);
    if (!isForUs) throw new ExchangeError(visit.provider, 'other_audience');
    // It answers another visit, so somebody has put a code of their own in the place of this one.
    if (said.nonce !== visit.nonce) throw new Refusal('not_found');
    return said;
  };

  return {
    addressToGo: (visit) => {
      const { signIn, clientId, question } = providerOf(visit);
      const address = new URL(signIn);
      address.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: returnTo,
        response_type: 'code',
        // So the code stands in no address, and so in no list of visited pages and in no log.
        response_mode: 'form_post',
        state: visit.state,
        nonce: visit.nonce,
        ...question(visit),
      }).toString();
      return address.href;
    },
    profileFor: async (visit, code) => {
      const { runs } = providerOf(visit);
      const said = await read(visit, await exchange(visit, code));
      const domain = said.email?.toLowerCase().split('@').at(-1) ?? '';
      return {
        subject: said.sub,
        email: said.email,
        hasMailbox: said.email_verified && runs(domain, said),
      };
    },
  };
}

/** Our settings are wrong, or they have changed something. The log keeps the name and not the text. */
class ExchangeError extends Error {
  constructor(provider: string, problem: string) {
    super(`${provider} and we do not understand each other: ${problem}`);
    this.name = `${provider}:${problem}`;
  }
}
