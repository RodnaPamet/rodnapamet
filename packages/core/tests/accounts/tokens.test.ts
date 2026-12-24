import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  codeFor,
  hashOfToken,
  idInLink,
  isCodeFor,
  isLinkOf,
  isRequestToken,
  isSame,
  linkToken,
  newSessionToken,
  newTicket,
  requestToken,
  visitWith,
  type Call,
  type Wish,
} from '../../src/accounts/tokens.ts';

describe('the token of a session', () => {
  it('cannot be guessed and goes into a cookie as it is', () => {
    expect(newSessionToken()).toMatch(/^[\w-]{43}$/u);
    expect(newSessionToken()).not.toBe(newSessionToken());
  });

  it('is kept as a hash that does not lead back', () => {
    const token = newSessionToken();

    expect(hashOfToken(token)).toHaveLength(32);
    expect(hashOfToken(token).equals(hashOfToken(token))).toBe(true);
    expect(hashOfToken(token).toString('base64url')).not.toBe(token);
  });
});

describe('the token in a link', () => {
  const secret = randomBytes(16).toString('hex');
  const wish: Wish = {
    id: randomUUID(),
    purpose: 'new_account',
    email: 'ana@example.org',
    createdAt: new Date('2027-03-01T08:00:00Z'),
  };
  const token = linkToken(secret, wish);

  it('says which wish it belongs to', () => {
    expect(token).toMatch(/^[\w-]{64}$/u);
    expect(idInLink(token)).toBe(wish.id);
    expect(isLinkOf(secret, wish, token)).toBe(true);
  });

  it.each([
    ['another thing', { purpose: 'new_password' as const }],
    ['another address', { email: 'boris@example.org' }],
    ['another time', { createdAt: new Date('2027-03-01T08:00:00.001Z') }],
    ['another wish', { id: randomUUID() }],
  ])('is worth nothing for %s', (_, change) => {
    expect(isLinkOf(secret, { ...wish, ...change }, token)).toBe(false);
  });

  it.each([
    ['signed by somebody else', linkToken(randomUUID(), wish)],
    ['that lost its end', token.slice(0, -4)],
    ['that is only an id', wish.id],
    ['that is empty', ''],
  ])('is worth nothing %s', (_, wrong) => {
    expect(isLinkOf(secret, wish, wrong)).toBe(false);
    expect(idInLink(wrong)).toMatch(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u);
  });
});

describe('the token for a request about personal data', () => {
  const secret = randomBytes(16).toString('hex');
  const asked = {
    id: randomUUID(),
    email: 'ana@example.org',
    createdAt: new Date('2027-03-01T08:00:00Z'),
  };
  const token = requestToken(secret, asked);

  it('says which request it belongs to', () => {
    expect(token).toMatch(/^[\w-]{64}$/u);
    expect(idInLink(token)).toBe(asked.id);
    expect(isRequestToken(secret, asked, token)).toBe(true);
  });

  it.each([
    ['another address', { email: 'boris@example.org' }],
    ['another time', { createdAt: new Date('2027-03-01T08:00:00.001Z') }],
    ['another request', { id: randomUUID() }],
  ])('is worth nothing for %s', (_, change) => {
    expect(isRequestToken(secret, { ...asked, ...change }, token)).toBe(false);
  });

  it('is worth nothing when it was made for something else', () => {
    const wish: Wish = { ...asked, purpose: 'new_account' };
    expect(isRequestToken(secret, asked, linkToken(secret, wish))).toBe(false);
    expect(isLinkOf(secret, wish, token)).toBe(false);
  });
});

describe('the code in a text message', () => {
  const secret = randomBytes(16).toString('hex');
  const call: Call = {
    id: randomUUID(),
    phone: '+359881234567',
    createdAt: new Date('2027-03-01T08:00:00Z'),
  };
  const others = Array.from({ length: 300 }, () => codeFor(secret, { ...call, id: randomUUID() }));

  it('has six digits, also when it begins with zeros', () => {
    for (const code of others) expect(code).toMatch(/^\d{6}$/u);
    expect(others.some((code) => code.startsWith('0'))).toBe(true);
  });

  it('is hardly ever the same twice', () => {
    expect(new Set(others).size).toBeGreaterThan(295);
  });

  it('is right for the telephone that waits for it', () => {
    expect(isCodeFor(secret, call, codeFor(secret, call))).toBe(true);
  });

  // By chance one in a million is right, so each case tries a few.
  it.each<[string, (time: number) => [string, Call]]>([
    ['another wish', () => [secret, { ...call, id: randomUUID() }]],
    ['another telephone', (n) => [secret, { ...call, phone: `+35988765432${n}` }]],
    ['another time', (n) => [secret, { ...call, createdAt: new Date(n) }]],
    ['another server', () => [randomUUID(), call]],
  ])('is wrong for %s', (_, change) => {
    const right = codeFor(secret, call);
    expect([1, 2, 3].every((time) => isCodeFor(...change(time), right))).toBe(false);
  });

  it.each(['', '12345', 'abcdef'])('is not "%s"', (given) => {
    expect(isCodeFor(secret, call, given)).toBe(false);
  });
});

describe('the code in a letter', () => {
  const secret = randomBytes(16).toString('hex');
  const call: Call = { id: randomUUID(), email: 'ana@example.org', createdAt: new Date(1) };

  it('is for its address only', () => {
    const code = codeFor(secret, call);
    const others = ['b', 'c', 'd'].map((name) => ({ ...call, email: `${name}@example.org` }));

    expect(isCodeFor(secret, call, code)).toBe(true);
    expect(others.every((other) => isCodeFor(secret, other, code))).toBe(false);
  });
});

describe('a visit to Google or Apple', () => {
  const secret = randomBytes(16).toString('hex');
  const ticket = newTicket();
  const visit = visitWith(secret, ticket, 'google', 'bg');
  const seals = (of: typeof visit) => [of.state.split('.').at(-1), of.nonce, of.verifier];

  it('is the same for whoever has the ticket, and has nothing to do with it to the eye', () => {
    expect(newTicket()).not.toBe(ticket);
    expect(visitWith(secret, ticket, 'google', 'bg')).toEqual(visit);
    expect(visit.state).toMatch(/^google\.bg\.[\w-]{43}$/u);
    expect(new Set([ticket, ...seals(visit)]).size).toBe(4);
  });

  it.each([
    ['ticket', visitWith(secret, newTicket(), 'google', 'bg')],
    ['provider', visitWith(secret, ticket, 'apple', 'bg')],
    ['language', visitWith(secret, ticket, 'google', 'en')],
    ['server', visitWith('another', ticket, 'google', 'bg')],
  ])('is another one with another %s', (_, other) => {
    expect(isSame(other.state, visit.state)).toBe(false);
    expect(seals(other).filter((seal) => seals(visit).includes(seal))).toEqual([]);
  });
});
