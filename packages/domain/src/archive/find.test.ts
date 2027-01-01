import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { extractOf, wordsAsked, wordsToFind } from './find.ts';

const PAGE = `ПѢСНИ
отъ нашия край

Сън сънувала Стоянка,
че е бѣлъ конь яздила, съ сребър-
на юзда.`;

describe('the words of a page', () => {
  it('stand there once, small and as we write them today', () => {
    expect(wordsToFind('Мома, МОМА и „момата“ – на 12 май 1876 г.')).toBe(
      ' мома и момата на 12 май 1876 г ',
    );
    expect(wordsToFind('Да\u0300 \u0435\u0300 ѝ е́ло ёлка, й Ïle')).toBe(' да е и ело елка й ile ');
  });

  it('stand there in each spelling that they may have today, and whole', () => {
    expect(wordsToFind(PAGE)).toBe(
      ' песни пясни от нашия край сън сънувала стоянка че е бял бел кон яздила с със сребърна юзда ',
    );
  });

  it('may be missing', () => {
    expect(wordsToFind('')).toBe('');
    expect(wordsToFind('* * *')).toBe('');
  });

  it('take no more room than eight spellings of each', () => {
    expect(wordsToFind('ѣѣѣѣѣѣ').trim().split(' ')).toHaveLength(8);
  });
});

/** As the database does it. */
const isOn = (page: string, typed: string) =>
  wordsAsked(typed).every((ways) => ways.some((way) => wordsToFind(page).includes(way)));

describe('the words that somebody looks for', () => {
  it.each([
    ['a word', 'край'],
    ['its beginning', 'сребър'],
    ['a word in capitals', 'СТОЯНКА'],
    ['the spelling of today', 'бял кон'],
    ['the spelling of that time', 'бѣлъ конь'],
    ['words in any order', 'юзда, песни'],
    ['small words that are missing', 'песни за край'],
    ['only a small word', 'че'],
  ])('are found by %s', (_what, typed) => {
    expect(isOn(PAGE, typed)).toBe(true);
  });

  it.each([
    ['that is not there', 'вълк'],
    ['that is there only in part', 'мома юзда'],
    ['whose end alone is there', 'зда'],
    ['so short that it would be everywhere', 'ю'],
    ['of two letters that only begins another', 'юз'],
  ])('are not found by one %s', (_what, typed) => {
    expect(isOn(PAGE, typed)).toBe(false);
  });

  it('say whether anything may follow', () => {
    expect(wordsAsked('12 май')).toEqual([[' 12 '], [' май']]);
    expect(wordsAsked('на на')).toEqual([[' на ']]);
    expect(wordsAsked('по-голям')).toEqual([[' голям']]);
    expect(wordsAsked('?!')).toEqual([]);
  });
});

const said = (text: string, typed: string) =>
  extractOf(text, wordsAsked(typed))
    .map(({ text: part, isFound }) => (isFound ? `[${part}]` : part))
    .join('|');

describe('an extract', () => {
  it('shows the words as they stand on the page, and marks them', () => {
    expect(said(PAGE, 'бял сребърна')).toBe(
      'ПѢСНИ отъ нашия край Сън сънувала Стоянка, че е |[бѣлъ]| конь яздила, съ |[сребърна]| юзда.',
    );
    expect(said('Песни', 'песни')).toBe('[Песни]');
  });

  const words = (count: number, word = 'дума') =>
    Array.from({ length: count }, () => word).join(' ');

  it('is a part of a long page, and never begins or ends within a word', () => {
    expect(said(`${words(30)} вълк ${words(60)}`, 'вълк')).toBe(
      `…${words(12)} |[вълк]| ${words(31)}…`,
    );
    expect(said(`вълк ${words(60)}`, 'вълк')).toBe(`[вълк]| ${words(43)}…`);
    expect(said(`${words(60)} вълк`, 'вълк')).toBe(`…${words(12)} |[вълк]`);
  });

  it('is where most of them stand together', () => {
    const far = words(60);
    expect(said(`вълк ${far} вълк и мечка ${far} мечка`, 'мечка вълк')).toContain(
      '|[вълк]| и |[мечка]| ',
    );
    // All else being equal, the first place.
    expect(said(`първи вълк ${far} втори вълк`, 'вълк')).toMatch(/^първи /u);
  });

  it('cuts only a word that is longer than all of it', () => {
    const long = 'а'.repeat(500);
    expect(said(`${'б'.repeat(100)}-${long}`, 'ааа')).toBe(`…|[${'а'.repeat(220)}]|…`);
  });

  it('is the beginning of the page if nothing is found', () => {
    expect(said('Мила мамо', 'вълк')).toBe('Мила мамо');
    expect(said('', 'вълк')).toBe('');
  });

  it('marks something on every page that is found, and changes nothing', async () => {
    const word = fc.constantFrom('бѣлъ', 'снѣгътъ', 'Конь', 'по-голѣмъ', 'май', '1876', 'й', 'съ');
    const text = fc.array(word, { minLength: 1, maxLength: 80 }).map((all) => all.join(' '));
    await fc.assert(
      fc.property(text, fc.constantFrom('бял', 'снег', 'голям май', 'с', '1876'), (page, typed) => {
        const parts = extractOf(page, wordsAsked(typed));
        const shown = parts.map((part) => part.text).join('');
        expect(page).toContain(shown.replaceAll('…', ''));
        expect(shown.length).toBeLessThanOrEqual(222);
        if (isOn(page, typed)) expect(parts.some(({ isFound }) => isFound)).toBe(true);
      }),
    );
  });
});
