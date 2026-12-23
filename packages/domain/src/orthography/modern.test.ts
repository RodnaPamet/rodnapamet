import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { modernForms, toModernSpelling } from './modern.ts';

describe('toModernSpelling', () => {
  it.each([
    // Silent letters at the end.
    ['градъ', 'град'],
    ['паметь', 'памет'],
    ['паметьта', 'паметта'],
    ['Кьосевъ', 'Кьосев'],
    // ѣ before hard and before soft syllables.
    ['бѣлъ', 'бял'],
    ['бѣла', 'бяла'],
    ['бѣли', 'бели'],
    ['голѣмо', 'голямо'],
    ['голѣмитѣ', 'големите'],
    ['хлѣбътъ', 'хлябът'],
    ['млѣченъ', 'млечен'],
    ['Вѣра', 'Вяра'],
    ['вѣрваме', 'вярваме'],
    ['вѣрность', 'вярност'],
    ['вѣрваше', 'вярваше'],
    ['Бѣлчо', 'Белчо'],
    ['промѣна', 'промяна'],
    ['тѣхната', 'тяхната'],
    ['тѣхнитѣ', 'техните'],
    ['тѣ', 'те'],
    ['цѣлъ', 'цял'],
    ['цѣль', 'цел'],
    ['човѣкътъ', 'човекът'],
    ['дѣдо', 'дядо'],
    ['дѣте', 'дете'],
    ['бѣлѣгъ', 'белег'],
    ['бѣлегътъ', 'белегът'],
    ['нѣкой', 'някой'],
    ['нѣкои', 'някои'],
    ['нѣма', 'няма'],
    ['нѣмецъ', 'немец'],
    ['трѣбваше', 'трябваше'],
    ['потрѣбитель', 'потребител'],
    // The stress moves to the ending.
    ['снѣгъ', 'сняг'],
    ['снѣгътъ', 'снегът'],
    ['свѣта', 'света'],
    ['цвѣтарка', 'цветарка'],
    ['живѣ', 'живя'],
    ['лѣта', 'лета'],
    ['лѣтата', 'летата'],
    ['срѣда', 'сряда'],
    ['срѣдата', 'средата'],
    ['тѣла', 'тела'],
    ['тѣлата', 'телата'],
    ['мѣсто', 'място'],
    ['мѣста', 'места'],
    ['мѣстата', 'местата'],
    ['мѣстна', 'местна'],
    ['мѣстната', 'местната'],
    ['мѣстно', 'местно'],
    ['мѣстностьта', 'местността'],
    ['снѣговалежъ', 'снеговалеж'],
    ['свѣтла', 'светла'],
    ['свѣтълъ', 'светъл'],
    ['цѣлувка', 'целувка'],
    // Past tenses.
    ['бѣхъ', 'бях'],
    ['бѣше', 'беше'],
    ['видѣхме', 'видяхме'],
    ['смѣсиха', 'смесиха'],
    ['прѣхапалъ', 'прехапал'],
    ['живѣлъ', 'живял'],
    ['живѣли', 'живели'],
    ['видѣ', 'видя'],
    // ѫ and ѭ.
    ['бѫдеще', 'бъдеще'],
    ['рѫцѣ', 'ръце'],
    ['сѫ', 'са'],
    ['четѫтъ', 'четат'],
    ['пекѫ', 'пека'],
    ['кѫтъ', 'кът'],
    ['прѫтъ', 'прът'],
    ['стоѭтъ', 'стоят'],
    // Words that changed in other ways.
    ['сърдце', 'сърце'],
    ['Праздникъ', 'Празник'],
    ['любовьта', 'любовта'],
    ['вѣроятно', 'вероятно'],
    ['вѣроизповѣдание', 'вероизповедание'],
    ['дѣлъ', 'дял'],
    ['нѣмъ', 'ням'],
  ])('%s is now %s', (old, modern) => {
    expect(toModernSpelling(old)).toBe(modern);
  });

  it('chooses the form of "с" and "в" by the word that follows', () => {
    expect(toModernSpelling('Съ любовь, съ здраве и съ „свои“ хора')).toBe(
      'С любов, със здраве и със „свои“ хора',
    );
    expect(toModernSpelling('Въ селото, въ Варна, въ Франция. СЪ')).toBe(
      'В селото, във Варна, във Франция. С',
    );
    expect(toModernSpelling('въ 1945 валѣше')).toBe('в 1945 валеше');
    expect(toModernSpelling('Съ здраве, СЪ ЗДРАВЕ')).toBe('Със здраве, СЪС ЗДРАВЕ');
  });

  it('keeps capitals, marks and other alphabets', () => {
    expect(toModernSpelling('СЪРДЦЕ и Сърдце, Ѣ, РОДНА ПАМЕТЬ © 2022')).toBe(
      'СЪРЦЕ и Сърце, Е, РОДНА ПАМЕТ © 2022',
    );
    expect(
      toModernSpelling('{count, plural, one {# записъ} other {# записа}} <link>тукъ</link>'),
    ).toBe('{count, plural, one {# запис} other {# записа}} <link>тук</link>');
  });

  it('keeps capital letters inside a word', () => {
    expect(toModernSpelling('РоднаПаметъ пази паметьта')).toBe('РоднаПамет пази паметта');
  });

  it('returns modern text unchanged', async () => {
    const letter = fc.constantFrom(...'абвгдежзийклмнопрстуфхцчшщъюяАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЮЯ');
    const word = fc.oneof(
      fc
        .string({ unit: letter, minLength: 1 })
        .filter((text) => !/(?:ъ$)|праздн|сърдц/iu.test(text)),
      fc.constantFrom('Кольо', 'синьо', 'шофьор', 'в', 'във', 'с', 'със', 'ѝ', '1945', 'Ireland'),
    );
    await fc.assert(
      fc.property(fc.array(word), (words) => {
        const text = words.join(' ');
        expect(toModernSpelling(text)).toBe(text);
      }),
    );
  });

  it('gives the same when applied twice', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom(...'аебвнмстхкщъьѣѫѭо АЕѢѪ') }), (text) => {
        const once = toModernSpelling(text);
        const twice = toModernSpelling(once);
        // Dropping the last letter may leave another silent one: only real words settle at once.
        if (!/[ъь](?![\p{L}])/iu.test(once)) expect(twice).toBe(once);
      }),
    );
  });
});

describe('modernForms', () => {
  it.each([
    ['бѣлъ', ['бял', 'бел']],
    ['бѣли', ['бели', 'бяли']],
    ['сѫ', ['са', 'съ']],
    ['Мѫжъ', ['мъж', 'маж']],
    ['стоѭтъ', ['стоят']],
    ['пѣѭтъ', ['пеят', 'пяят']],
    ['пътникъ', ['пътник']],
    ['паметьта', ['паметта']],
    ['Кьосевъ', ['кьосев']],
    ['съ', ['с', 'със']],
    ['въ', ['в', 'във']],
    ['град', ['град']],
  ])('%s may be %j', (old, forms) => {
    expect(modernForms(old)).toEqual(forms);
  });

  it('always starts with the usual form and never holds an old letter', async () => {
    const word = fc.string({
      unit: fc.constantFrom(...'абвлмнрстеиоѣѫ'),
      minLength: 1,
      maxLength: 8,
    });
    await fc.assert(
      fc.property(word, (old) => {
        const forms = modernForms(old);
        expect(forms[0]).toBe(toModernSpelling(old));
        expect(forms.join('')).not.toMatch(/[ѣѫѭ]/u);
        expect(new Set(forms).size).toBe(forms.length);
      }),
    );
  });

  it('does not grow without end', () => {
    const forms = modernForms('ѣ'.repeat(40));
    expect(forms.length).toBeLessThanOrEqual(65);
    expect(forms.join('')).not.toContain('ѣ');
  });
});
