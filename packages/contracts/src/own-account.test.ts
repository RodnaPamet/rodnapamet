import { describe, expect, it } from 'vitest';
import {
  askForContactCode,
  changeContact,
  changePassword,
  getAccount,
  removeContact,
} from './own-account.ts';

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';

describe('a wish for another address or telephone', () => {
  it.each([
    [{ kind: 'email', email: ' Ana@Example.org ' }, { email: 'ana@example.org' }],
    [{ kind: 'phone', phone: '088 123 4567' }, { phone: '+359881234567' }],
  ])('has it written in one way: %j', (typed, contact) => {
    const wish = { id: ID, ...typed };
    expect(askForContactCode.body.parse(wish)).toEqual({ ...wish, ...contact });
  });

  it.each([
    ['of no kind', { email: 'ana@example.org' }],
    ['of a kind that we do not have', { kind: 'fax', phone: '0881234567' }],
    ['with the wrong one of the two', { kind: 'email', phone: '0881234567' }],
    ['with a personal number', { kind: 'email', email: '7523169263@example.org' }],
    ['with a telephone that gets no messages', { kind: 'phone', phone: '02 987 65 43' }],
  ])('is refused %s', (_, typed) => {
    expect(askForContactCode.body.safeParse({ id: ID, ...typed }).success).toBe(false);
  });

  it('carries the id of its sender', () => {
    const wish = { kind: 'email', email: 'ana@example.org' };
    expect(askForContactCode.body.safeParse(wish).success).toBe(false);
  });
});

it('takes a code as telephones show it', () => {
  expect(changeContact.body.parse({ id: ID, code: ' 012 345 ' })).toEqual({
    id: ID,
    code: '012345',
  });
  expect(changeContact.body.safeParse({ id: ID, code: '12345' }).success).toBe(false);
});

it('removes nothing but an address or a telephone', () => {
  expect(removeContact.params.safeParse({ kind: 'phone' }).success).toBe(true);
  expect(removeContact.params.safeParse({ kind: 'password' }).success).toBe(false);
});

it('takes a new password only if it is long enough', () => {
  expect(changePassword.body.safeParse({ password: 'синьо небе над реката' }).success).toBe(true);
  expect(changePassword.body.safeParse({ password: 'я'.repeat(9) }).success).toBe(false);
});

it('says of an account no more than its owner needs', () => {
  const account = {
    email: null,
    phone: '+359881234567',
    hasPassword: false,
    canChangeUntil: null,
    leavesAt: null,
    itemsStay: false,
    itemsThatMayStay: 0,
    secondStep: { since: '2027-03-01T08:00:00.000Z', recoveryCodesLeft: 9 },
    passkeys: [
      { id: ID, device: 'Safari, iOS', since: '2027-03-01T08:00:00.000Z', lastUsedAt: null },
    ],
  };
  const more = account.passkeys.map((passkey) => ({ ...passkey, credential: 'aB-_' }));
  expect(getAccount.response.parse({ ...account, passkeys: more, id: ID })).toEqual(account);
});
