import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  hashSlipCode,
  hashTogether,
  isPassword,
  whichIs,
} from '../../src/accounts/hash.ts';

const PASSWORD = 'три синджира роби';

it('knows the password again, and no other', async () => {
  const hash = await hashPassword(PASSWORD);

  expect(await isPassword(PASSWORD, hash)).toBe(true);
  expect(await isPassword(`${PASSWORD} `, hash)).toBe(false);
});

it('costs what the cheat sheet of OWASP asks for', async () => {
  expect(await hashPassword(PASSWORD)).toMatch(
    /^\$argon2id\$v=19\$m=47104,t=1,p=1\$[\w+/]{22}\$[\w+/]{43}$/u,
  );
});

it('writes the same password differently each time', async () => {
  expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
});

it('reads what another library for argon2 has written, also with another cost', async () => {
  // From the tests of the reference implementation: argon2id, version 19, t=2, m=2^16, p=1.
  const hash =
    '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc';

  expect(await isPassword('password', hash)).toBe(true);
  expect(await isPassword('Password', hash)).toBe(false);
});

it('takes one letter for the same, however the keyboard has typed it', async () => {
  const typed = 'й'.normalize('NFD');
  expect(typed).toHaveLength(2);

  expect(await isPassword(`${typed}ordanka`, await hashPassword('йordanka'))).toBe(true);
});

it('says no where there is no password', async () => {
  expect(await isPassword(PASSWORD)).toBe(false);
});

it('does not guess what a hash of somebody else means', async () => {
  await expect(isPassword(PASSWORD, '$2y$10$abcdefghijklmnopqrstuv')).rejects.toThrow(
    'This is not a hash that we have written.',
  );
});

describe('words that belong together', () => {
  const CODES = ['ABCE-HKMP', 'TXY2-3456', '79AB-CEHK'];

  it('are found with one calculation, because they share their salt', async () => {
    const hashes = await hashTogether(CODES);

    expect(new Set(hashes.map((hash) => hash.split('$')[4])).size).toBe(1);
    expect(new Set(hashes).size).toBe(CODES.length);
    expect(await Promise.all(CODES.map((code) => whichIs(code, hashes)))).toEqual(hashes);
    expect(await whichIs('ABCE-HKMX', hashes)).toBeUndefined();
    expect(await isPassword(CODES[1] ?? '', String(hashes[1]))).toBe(true);
  });

  it('have another salt each time', async () => {
    expect(await hashTogether(CODES.slice(0, 1))).not.toEqual(
      await hashTogether(CODES.slice(0, 1)),
    );
  });

  it('are not found where there are none', async () => {
    expect(await whichIs('ABCE-HKMP', [])).toBeUndefined();
  });
});

it('finds the code on a slip of paper also in years: this hash never changes', async () => {
  expect((await hashSlipCode('123456789012')).toString('hex')).toBe(
    'd981a93c9822fa564225de4c80776e54b6fa13f8cb1bbb5f770024aa62f3a4b4',
  );
});
