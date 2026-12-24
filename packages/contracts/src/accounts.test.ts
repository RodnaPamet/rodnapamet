import { describe, expect, it } from 'vitest';
import {
  askForCode,
  confirmSignUp,
  returnFromProvider,
  setNewPassword,
  signIn,
  signInWithApp,
  signInWithCode,
  signInWithCodeInApp,
  signUp,
} from './accounts.ts';
import { visitOf } from './fields.ts';

const WISH = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  email: 'ana@example.org',
  password: 'синьо небе над реката',
  language: 'bg',
};
const TOKEN = 'Ab-_'.repeat(16);

describe('a wish for an account', () => {
  it('has its address in small letters, and its password exactly as it was typed', () => {
    const typed = { ...WISH, email: ' Ana@Example.org ', password: '  Два интервала  ' };
    expect(signUp.body.parse(typed)).toEqual({ ...typed, email: 'ana@example.org' });
  });

  it.each([
    ['a short password', { password: 'я'.repeat(9) }],
    ['an endless password', { password: 'я'.repeat(201) }],
    ['no address', { email: 'ana' }],
    // Has a valid check digit. It would belong to somebody born in 1875.
    ['a personal number in the address', { email: '7523169263@example.org' }],
    ['no id', { id: '1' }],
    ['a language that we do not have', { language: 'de' }],
  ])('is refused with %s', (_, changes) => {
    expect(signUp.body.safeParse({ ...WISH, ...changes }).success).toBe(false);
  });
});

describe('a password', () => {
  it.each([10, 64, 200])('may have %i characters', (length) => {
    expect(signUp.body.safeParse({ ...WISH, password: 'я'.repeat(length) }).success).toBe(true);
  });

  it('must be long only when it is new', () => {
    const given = { token: TOKEN, password: 'кратка' };
    expect(confirmSignUp.body.safeParse(given).success).toBe(true);
    expect(signIn.body.safeParse({ ...given, email: WISH.email }).success).toBe(true);
    expect(setNewPassword.body.safeParse(given).success).toBe(false);
  });
});

describe('the end of a link', () => {
  it.each(['', TOKEN.slice(1), `${TOKEN}A`, `${TOKEN.slice(1)}=`])('is not "%s"', (token) => {
    expect(confirmSignUp.body.safeParse({ token, password: 'x' }).success).toBe(false);
  });
});

describe('a telephone number', () => {
  const wish = (phone: string) => ({ id: WISH.id, phone, language: 'bg' });

  it('arrives in one way, however it was typed', () => {
    expect(askForCode.body.parse(wish('088 123 4567'))).toEqual(wish('+359881234567'));
  });

  it.each(['', '02 123 4567', '+49 151 23456789', `088${' '.repeat(40)}1234567`])(
    'is refused if no code can go there: "%s"',
    (phone) => {
      expect(askForCode.body.safeParse(wish(phone)).success).toBe(false);
    },
  );
});

describe('a code', () => {
  const given = (code: string) => signInWithCode.body.safeParse({ id: WISH.id, code });

  it('may have gaps', () => {
    expect(given(' 012 345 ').data?.code).toBe('012345');
  });

  it.each(['', '12345', '1234567', '12345a', '12345٣'])('is not "%s"', (code) => {
    expect(given(code).success).toBe(false);
  });

  it.each([
    [undefined, true],
    [true, true],
    [false, true],
    ['yes', false],
  ])('may come with an answer to whose account it is: %s', (isMine, isRight) => {
    const answer = { id: WISH.id, code: '012345', isMine };
    expect(signInWithCode.body.safeParse(answer).success).toBe(isRight);
    expect(
      signInWithCodeInApp.body.safeParse({ ...answer, device: 'Телефонът на Ана' }).success,
    ).toBe(isRight);
  });

  it.each([
    [undefined, true],
    ['Ана Петрова', true],
    ['', false],
    ['я'.repeat(101), false],
    ['Ана 7523169263', false],
  ])('may come with the name in the profile: %s', (name, isRight) => {
    const answer = { id: WISH.id, code: '012345', isMine: true, name };
    expect(signInWithCode.body.safeParse(answer).success).toBe(isRight);
  });
});

describe('a telephone', () => {
  const given = { email: WISH.email, password: 'x' };
  it.each([
    ['Телефонът на Ана', true],
    ['', false],
    ['два\nреда', false],
    ['я'.repeat(101), false],
  ])('may be called "%s": %s', (device, isRight) => {
    expect(signInWithApp.body.safeParse({ ...given, device }).success).toBe(isRight);
  });
});

describe('the way back from Google and Apple', () => {
  const seal = 'Ab-_'.repeat(11).slice(1);

  it('may have no code, and what else they send is left out', () => {
    const state = `apple.bg.${seal}`;
    const sent = { state, error: 'user_cancelled_authorize' };
    expect(returnFromProvider.body.parse(sent)).toEqual({ state });
    expect(visitOf(state)).toEqual({ provider: 'apple', language: 'bg' });
  });

  it.each(['', seal, `github.bg.${seal}`, `google.de.${seal}`, `google.bg.${seal}A`])(
    'is not known by "%s"',
    (state) => {
      expect(returnFromProvider.body.safeParse({ code: '1', state }).success).toBe(false);
    },
  );
});
