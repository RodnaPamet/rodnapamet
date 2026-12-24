import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { decodeJwt, SignJWT, UnsecuredJWT, type JWTPayload } from 'jose';
import { describe, expect, it, vi } from 'vitest';
import { visitWith } from '../src/accounts/tokens.ts';
import { openProviders, type ProviderOptions } from '../src/providers.ts';
import { testClock, testProviders, type Said } from '../src/testing/index.ts';

const RETURN = 'https://site.invalid/returns';
const ANA = { sub: '1077', email: 'ana@example.org', email_verified: true };
const MINUTE = 60_000;
const GONE = { code: 'not_found' };
const TROUBLE = { code: 'unavailable' };
const NAMES = ['google', 'apple'] as const;
type Name = (typeof NAMES)[number];

async function world(change: Partial<ProviderOptions> = {}) {
  const clock = testClock();
  const elsewhere = await testProviders(clock.now);
  const { keys, fetch } = elsewhere;
  const options = { keys, fetch, clock, returnTo: RETURN, ...change };
  const providers = openProviders(options);
  const visitOf = (name: Name, ticket = 'ticket') => visitWith('secret', ticket, name, 'bg');
  /** What we hear of somebody who signs in there. */
  const hear = async (name: Name, said: Said = ANA) => {
    const visit = visitOf(name);
    const { code } = elsewhere.agree(providers.addressToGo(visit), said);
    return providers.profileFor(visit, code);
  };
  return { ...elsewhere, options, clock, providers, visitOf, hear };
}

/** Something of theirs that answers in another way. */
const answering = (work: () => Response | Promise<Response>) => ({
  fetch: () => Promise.resolve().then(work),
});

describe('the address to which the browser goes', () => {
  it('asks Google for the address only, and for an answer that stands in no address', async () => {
    const { providers, visitOf, keys } = await world();
    const visit = visitOf('google');
    const address = new URL(providers.addressToGo(visit));

    expect(address.origin + address.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(address.searchParams)).toEqual({
      client_id: keys.google.clientId,
      redirect_uri: RETURN,
      response_type: 'code',
      response_mode: 'form_post',
      scope: 'openid email',
      state: visit.state,
      nonce: visit.nonce,
      code_challenge: expect.stringMatching(/^[\w-]{43}$/u) as string,
      code_challenge_method: 'S256',
    });
    expect(address.href).not.toContain(visit.verifier);
    expect(address.href).not.toContain(keys.google.clientSecret);
  });

  it('asks Apple for the same', async () => {
    const { providers, visitOf, keys } = await world();
    const visit = visitOf('apple');
    const address = new URL(providers.addressToGo(visit));

    expect(address.origin + address.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(Object.fromEntries(address.searchParams)).toEqual({
      client_id: keys.apple.clientId,
      redirect_uri: RETURN,
      response_type: 'code',
      response_mode: 'form_post',
      scope: 'email',
      state: visit.state,
      nonce: visit.nonce,
    });
  });

  it.each(NAMES)('does not exist without the keys of %s', async (name) => {
    const { providers, visitOf } = await world({ keys: {} });

    expect(() => providers.addressToGo(visitOf(name))).toThrow(expect.objectContaining(TROUBLE));
    await expect(providers.profileFor(visitOf(name), 'code')).rejects.toMatchObject(TROUBLE);
  });
});

describe.each(NAMES)('somebody who comes back from %s', (name) => {
  it('has a number there and an address', async () => {
    const { hear } = await world();

    expect(await hear(name)).toEqual({ subject: ANA.sub, email: ANA.email, hasMailbox: false });
  });

  it('may keep the address to themselves', async () => {
    const { hear } = await world();

    expect(await hear(name, { sub: ANA.sub })).toEqual({
      subject: ANA.sub,
      email: undefined,
      hasMailbox: false,
    });
  });

  it('comes once with each code', async () => {
    const { agree, providers, visitOf } = await world();
    const visit = visitOf(name);
    const { code } = agree(providers.addressToGo(visit), ANA);
    await providers.profileFor(visit, code);

    await expect(providers.profileFor(visit, code)).rejects.toMatchObject(GONE);
  });

  it('cannot bring the code of another visit', async () => {
    const { agree, providers, visitOf } = await world();
    const [mine, theirs] = [visitOf(name), visitOf(name, 'another ticket')];
    const { code } = agree(providers.addressToGo(theirs), ANA);
    // As if the provider had not noticed it.
    const visit = { ...mine, verifier: theirs.verifier };

    await expect(providers.profileFor(visit, code)).rejects.toMatchObject(GONE);
  });

  it.each<[string, Said, string]>([
    ['is for another site', { aud: 'another site' }, 'aud'],
    [
      'is for several sites',
      { aud: ['site.google.test', 'test.site', 'another'] },
      'other_audience',
    ],
    ['was made for another site', { azp: 'another site' }, 'other_audience'],
    ['comes from somebody else', { iss: 'https://accounts.example.org' }, 'iss'],
    ['is too old', { exp: 1 }, 'exp'],
    ['never ends', { exp: undefined }, 'exp'],
    ['says nothing of its time', { iat: undefined }, 'iat'],
    ['has no number', { sub: '' }, 'sub'],
    ['has no sign of the visit', { nonce: undefined }, 'nonce'],
  ])('is not believed if the answer %s', async (_, wrong, reason) => {
    const { hear } = await world();

    await expect(hear(name, { ...ANA, ...wrong })).rejects.toThrow(reason);
  });

  it('is not believed if somebody else has signed the answer', async () => {
    const { agree, options, visitOf } = await world();
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const theirs = { ...publicKey.export({ format: 'jwk' }), kid: 'first', alg: 'RS256' };
    const providers = openProviders({
      ...options,
      fetch: async (to, init) =>
        init?.method === 'POST' ? options.fetch(to, init) : Response.json({ keys: [theirs] }),
    });
    const visit = visitOf(name);
    const { code } = agree(providers.addressToGo(visit), ANA);

    await expect(providers.profileFor(visit, code)).rejects.toThrow('signature');
  });

  it.each<[string, (said: JWTPayload) => string | Promise<string>, string]>([
    ['nobody', (said) => new UnsecuredJWT(said).encode(), 'alg'],
    [
      'whoever shares a secret with us',
      (said) => new SignJWT(said).setProtectedHeader({ alg: 'HS256' }).sign(randomBytes(32)),
      'alg',
    ],
    [
      'somebody who brings the key along',
      (said) => {
        const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
        const theirs = {
          jwk: publicKey.export({ format: 'jwk' }),
          jku: 'https://example.org/keys',
        };
        return new SignJWT(said)
          .setProtectedHeader({ alg: 'RS256', kid: 'first', ...theirs })
          .sign(privateKey);
      },
      'signature',
    ],
  ])('is not believed if the answer is signed by %s', async (_, sign, reason) => {
    const { agree, options, visitOf } = await world();
    const providers = openProviders({
      ...options,
      fetch: async (to, init) => {
        const answer = await options.fetch(to, init);
        if (init?.method !== 'POST') return answer;
        const { id_token: real } = (await answer.json()) as { readonly id_token: string };
        return Response.json({ id_token: await sign(decodeJwt(real)) });
      },
    });
    const visit = visitOf(name);
    const { code } = agree(providers.addressToGo(visit), ANA);

    await expect(providers.profileFor(visit, code)).rejects.toThrow(reason);
  });

  it('may bring an answer from a clock that differs a little', async () => {
    const { clock, hear } = await world();
    const seconds = Math.floor(clock.now().getTime() / 1000);

    expect(await hear(name, { ...ANA, exp: seconds - 30 })).toBeTruthy();
    await expect(hear(name, { ...ANA, exp: seconds - 90 })).rejects.toThrow('exp');
  });

  it('has to wait if they do not answer, and we say so', async () => {
    for (const work of [
      () => Promise.reject(new TypeError('fetch failed')),
      () => new Response('We will be back soon.', { status: 503 }),
    ]) {
      const { providers, visitOf } = await world(answering(work));
      await expect(providers.profileFor(visitOf(name), 'code')).rejects.toMatchObject(TROUBLE);
    }
  });

  it.each([
    [Response.json({ error: 'invalid_client' }, { status: 401 }), `${name}:invalid_client`],
    [Response.json({ error: 'Ана is here!' }, { status: 400 }), `${name}:400`],
    [new Response('<html>', { status: 404 }), `${name}:404`],
  ])('leaves the reason in the log if they do not know us', async (answer, reason) => {
    const { providers, visitOf } = await world(answering(() => answer));

    await expect(providers.profileFor(visitOf(name), 'code')).rejects.toMatchObject({
      name: reason,
    });
  });

  it('is not believed if the answer is something else', async () => {
    for (const answer of [Response.json({}), new Response('<html>'), Response.json(null)]) {
      const { providers, visitOf } = await world(answering(() => answer));
      await expect(providers.profileFor(visitOf(name), 'code')).rejects.toMatchObject({
        name: 'ZodError',
      });
    }
  });
});

describe('a mailbox', () => {
  const domain = 'school.example.org';

  it.each<[Name, string, Said, boolean]>([
    ['google', 'ana@gmail.com', {}, true],
    ['google', 'Ana@GMail.com', {}, true],
    ['google', 'ana@gmail.com', { email_verified: false }, false],
    ['google', 'ana@gmail.com', { email_verified: undefined }, false],
    ['google', 'ana@gmail.com.example.org', {}, false],
    ['google', `ana@${domain}`, { hd: domain }, true],
    ['google', `ana@${domain}`, {}, false],
    ['google', 'ana@icloud.com', {}, false],
    ['apple', 'ana@icloud.com', {}, true],
    ['apple', 'abc123@privaterelay.appleid.com', { email_verified: 'true' }, true],
    ['apple', 'ana@icloud.com', { email_verified: 'false' }, false],
    ['apple', 'ana@gmail.com', {}, false],
    ['apple', `ana@${domain}`, { hd: domain }, false],
  ])('at %s with %s and %j is theirs: %s', async (name, email, said, hasMailbox) => {
    const { hear } = await world();

    expect(await hear(name, { ...ANA, email, ...said })).toMatchObject({ email, hasMailbox });
  });
});

it('asks each time for the profile, but only seldom with which key they sign', async () => {
  const { asked, clock, hear } = await world();
  await hear('google');
  await hear('google');
  expect(asked).toEqual([
    'https://oauth2.googleapis.com/token',
    'https://www.googleapis.com/oauth2/v3/certs',
    'https://oauth2.googleapis.com/token',
  ]);

  clock.advance(20 * MINUTE);
  expect(await hear('apple')).toBeTruthy();
  expect(asked.slice(3)).toEqual([
    'https://appleid.apple.com/auth/token',
    'https://appleid.apple.com/auth/keys',
  ]);
});

it('uses the network unless a test says otherwise', async () => {
  const { options, visitOf } = await world();
  const onNetwork = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('no network'));
  const { keys, returnTo, clock } = options;

  await expect(
    openProviders({ keys, returnTo, clock }).profileFor(visitOf('google'), 'code'),
  ).rejects.toMatchObject(TROUBLE);
  expect(onNetwork).toHaveBeenCalledOnce();
  onNetwork.mockRestore();
});
