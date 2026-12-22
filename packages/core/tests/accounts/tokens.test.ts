import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashOfToken, idInLink, linkToken, newSessionToken } from '../../src/accounts/tokens.ts';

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
  const id = randomUUID();
  const token = linkToken(secret, 'new_account', id);

  it('says which wish it belongs to', () => {
    expect(token).toMatch(/^[\w-]{64}$/u);
    expect(idInLink(secret, 'new_account', token)).toBe(id);
  });

  it.each([
    ['for something else', () => idInLink(secret, 'new_password', token)],
    ['signed by somebody else', () => idInLink(randomUUID(), 'new_account', token)],
    ['with another id', () => idInLink(secret, 'new_account', `AAAA${token.slice(4)}`)],
    ['that lost its end', () => idInLink(secret, 'new_account', token.slice(0, -4))],
    ['that is only an id', () => idInLink(secret, 'new_account', id)],
    ['that is empty', () => idInLink(secret, 'new_account', '')],
  ])('is worth nothing %s', (_, read) => {
    expect(read()).toBeUndefined();
  });
});
