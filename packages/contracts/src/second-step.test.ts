import { describe, expect, it } from 'vitest';
import { confirmAuthenticator, finishSignIn, finishSignInInApp } from './second-step.ts';

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';

describe('the second step', () => {
  it.each(['123456', '123 456', 'ABCE-HKMP-TXY2-3456', 'авсе нкмр тху2 3456'])(
    'takes a code from the app and one from paper: %s',
    (code) => {
      expect(finishSignIn.body.parse({ id: ID, code: ` ${code} ` })).toEqual({ id: ID, code });
    },
  );

  it.each([
    ['without a code', { id: ID, code: ' ' }],
    ['with a book instead of a code', { id: ID, code: '1'.repeat(61) }],
    ['without the first step', { code: '123456' }],
  ])('is refused %s', (_, typed) => {
    expect(finishSignIn.body.safeParse(typed).success).toBe(false);
  });

  it('in an app has the name of the device', () => {
    const typed = { id: ID, code: '123456' };
    expect(finishSignInInApp.body.safeParse(typed).success).toBe(false);
    expect(finishSignInInApp.body.safeParse({ ...typed, device: 'iPhone' }).success).toBe(true);
  });
});

it('is turned on with a code from the app, not with one from paper', () => {
  expect(confirmAuthenticator.body.parse({ code: '123 456' })).toEqual({ code: '123456' });
  expect(confirmAuthenticator.body.safeParse({ code: 'ABCE-HKMP-TXY2-3456' }).success).toBe(false);
});
