import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { withOldLetters } from './misread.ts';
import { toModernSpelling } from './modern.ts';

/** Enough old words around it to know that the text is old. */
const old = (words: string) => `младъ юноша ${words} гробъ`;

describe('letters that no program has learnt', () => {
  it.each([
    ['свЪтъ', 'свѣтъ'],
    ['цвЬтъ', 'цвѣтъ'],
    ['свБтъ', 'свѣтъ'],
    ['нЪмаше', 'нѣмаше'],
    ['намВри', 'намѣри'],
    ['видЪ, че', 'видѣ, че'],
    ['Ъхъ', 'ѣхъ'],
    ['пжть', 'пѫть'],
    ['джбъ', 'дѫбъ'],
    ['сж били', 'сѫ били'],
    ['могжщъ', 'могѫщъ'],
    ['нжжда', 'нѫжда'],
    ['мжжъ', 'мѫжъ'],
    ['жжтва', 'жѫтва'],
    ['трждъ', 'трѫдъ'],
    ['Пжть', 'Пѫть'],
    ['ПЖТЬ', 'ПѪТЬ'],
    ['аВЖ', 'аВѪ'],
  ])('are put back: %s is %s', (read, written) => {
    expect(withOldLetters(old(read))).toBe(old(written));
  });

  it.each([
    'утвърждение',
    'дължность',
    'Българинъ',
    'БЪЛГАРИЯ',
    'Василъ',
    'жена',
    'мѫжъ',
    'ржавъ',
    'дружба',
    'ХІХ вѣкъ',
  ])('are left alone in %s', (written) => {
    expect(withOldLetters(old(written))).toBe(old(written));
  });

  it('are not looked for in text of today', () => {
    const today = 'Протокол от събранието. АдресЪт на вБ и джб е в приложението.';

    expect(withOldLetters(today)).toBe(today);
    expect(withOldLetters('')).toBe('');
  });

  it('are not looked for because a text of today quotes an old word', () => {
    const quoting = `${'дума '.repeat(18)}гробъ джб`;
    const quotingMore = `${'дума '.repeat(17)}гробъ джб`;

    expect(withOldLetters(quoting)).toBe(quoting);
    expect(withOldLetters(quotingMore)).toBe(`${'дума '.repeat(17)}гробъ дѫб`);
  });

  it('never makes a text longer or shorter, and a second time changes nothing', async () => {
    const signs = fc.constantFrom(...'аеъьжѫѣдтсрлнБВЪЬЖѪѢ '.split(''));

    await fc.assert(
      fc.property(fc.array(signs, { maxLength: 60 }), (letters) => {
        const read = old(letters.join(''));
        const once = withOldLetters(read);

        expect(once).toHaveLength(read.length);
        expect(withOldLetters(once)).toBe(once);
      }),
    );
  });

  it('lead to the spelling of today', () => {
    expect(toModernSpelling(withOldLetters(old('пжть бЪлъ')))).toBe('млад юноша път бял гроб');
  });
});
