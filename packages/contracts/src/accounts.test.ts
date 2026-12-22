import { describe, expect, it } from 'vitest';
import { confirmSignUp, setNewPassword, signIn, signInWithApp, signUp } from './accounts.ts';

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
