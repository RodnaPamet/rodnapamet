import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashOfToken,
  idInLink,
  isLinkOf,
  linkToken,
  newSessionToken,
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
