import { describe, expect, it } from 'vitest';
import { isGuessable } from './password.ts';

const EMAIL = 'ana.primerova77@poshta.example';

describe('a password that others would soon try', () => {
  it.each([
    ['a telephone number', '0888 123 457'],
    ['a telephone number of the whole world', '+359 (88) 812-3457'],
    ['a date', '03.03.1878 03/03'],
    ['an ЕГН with words', 'егн е 7523169263'],
    ['four characters again and again', 'абвзабвзабвз'],
    ['a row of the keyboard', 'qwertyuiop12345'],
    ['a row backwards', '0987654321poiu!'],
    ['a row of the keyboard by sound', 'ЯВЕРТЪУИОП'],
    ['a row of the standard keyboard', 'уеишщксдзц5'],
    ['the alphabet', 'абвгдежзий'],
    ['the alphabet in Latin letters', 'xabcdefghy!'],
    ['our name', 'RodnaPamet2026'],
    ['our name with a space', 'Родна памет 26'],
    ['the name in the address', 'Primerova1985'],
    ['both names in the address', 'ana-primerova77'],
    ['where the mail is', 'poshta!2026'],
  ])('%s', (_, password) => {
    expect(isGuessable(password, EMAIL)).toBe(true);
  });
});

describe('a password that says little', () => {
  it.each([
    ['words', 'три патици на реката'],
    ['a name and enough besides', 'primerova-ot-selo'],
    ['our name and enough besides', 'rodnapamet koza 5'],
    ['a short run', 'qwe-елха-rty'],
    ['part of a name that is too short to count', 'an-an-пчела-an'],
    ['many digits and something else', '1896 дъба 1902'],
    ['five different characters', 'абвзъабвзъ'],
    ['random letters', 'kT9-vv2rXp'],
  ])('%s', (_, password) => {
    expect(isGuessable(password, EMAIL)).toBe(false);
  });

  it('depends on whose it is', () => {
    expect(isGuessable('Primerova1985', 'ivan@poshta.example')).toBe(false);
    expect(isGuessable('an-елха-9', 'an@poshta.example')).toBe(false);
  });
});

it('leaves six characters that nobody knows, and not five', () => {
  expect(isGuessable('primerova елха', EMAIL)).toBe(true);
  expect(isGuessable('primerova  елха', EMAIL)).toBe(false);
});
