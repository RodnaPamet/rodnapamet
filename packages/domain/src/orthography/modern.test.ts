import fc from 'fast-check';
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
    ['промѣна', 'промяна'],
    ['тѣхната', 'тяхната'],
    ['тѣхнитѣ', 'техните'],
    ['тѣ', 'те'],
    ['цѣлъ', 'цял'],
    ['цѣль', 'цел'],
    ['човѣкътъ', 'човекът'],
    ['дѣдо', 'дядо'],
    ['дѣте', 'дете'],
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
    ['мѣсто', 'място'],
    ['мѣста', 'места'],
    // Past tenses.
    ['бѣхъ', 'бях'],
    ['бѣше', 'беше'],
    ['видѣхме', 'видяхме'],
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
    ['стоѭтъ', 'стоят'],
    // Words that changed in other ways.
    ['сърдце', 'сърце'],
    ['Праздникъ', 'Празник'],
    ['любовьта', 'любовта'],
    ['вѣроятно', 'вероятно'],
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
  });

  it('keeps capitals, marks and other alphabets', () => {
    expect(toModernSpelling('СЪРДЦЕ и Сърдце, Ѣ, РОДНА ПАМЕТЬ © 2022')).toBe(
      'СЪРЦЕ и Сърце, Е, РОДНА ПАМЕТ © 2022',
    );
    expect(
      toModernSpelling('{count, plural, one {# записъ} other {# записа}} <link>тукъ</link>'),
    ).toBe('{count, plural, one {# запис} other {# записа}} <link>тук</link>');
  });

  it('does not touch the name of the platform', () => {
    expect(toModernSpelling('РоднаПаметъ пази паметьта')).toBe('РоднаПаметъ пази паметта');
  });

  it('returns modern text unchanged', () => {
    const letter = fc.constantFrom(...'абвгдежзийклмнопрстуфхцчшщъюяАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЮЯ');
    const word = fc.oneof(
      fc
        .string({ unit: letter, minLength: 1 })
        .filter((text) => !/(?:ъ$)|праздн|сърдц/iu.test(text)),
      fc.constantFrom('Кольо', 'синьо', 'шофьор', 'в', 'във', 'с', 'със', 'ѝ', '1945', 'Ireland'),
    );
    fc.assert(
      fc.property(fc.array(word), (words) => {
        const text = words.join(' ');
        expect(toModernSpelling(text)).toBe(text);
      }),
    );
  });

  it('gives the same when applied twice', () => {
    fc.assert(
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
    ['съ', ['с', 'със']],
    ['въ', ['в', 'във']],
    ['град', ['град']],
  ])('%s may be %j', (old, forms) => {
    expect(modernForms(old)).toEqual(forms);
  });

  it('always starts with the usual form and never holds an old letter', () => {
    const word = fc.string({
      unit: fc.constantFrom(...'абвлмнрстеиоѣѫ'),
      minLength: 1,
      maxLength: 8,
    });
    fc.assert(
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
