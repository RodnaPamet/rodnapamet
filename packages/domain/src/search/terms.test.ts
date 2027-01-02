import { describe, expect, it } from 'vitest';
import { asWritten, extractFor, soundsIn, termsAsked, termsIn } from './terms.ts';

const found = (text: string, typed: string) =>
  extractFor(text, termsAsked(typed)).flatMap(({ text: part, isFound }) => (isFound ? part : []));

describe('the words of a text', () => {
  it('stand there once for all their forms, and the one that is there most often first', () => {
    expect(termsIn('Снимката е стара. Старите снимки и стара къща.')).toEqual([
      ...['стар', 'снимк', 'е', 'и', 'къщ'],
    ]);
  });

  it('are in the spelling of today, also where nobody can tell for sure which that is', () => {
    expect(termsIn('Бѣлъ конь')).toEqual(['бял', 'кон']);
    expect(termsIn('бели коне')).toEqual(['бял', 'кон']);
  });

  it('hold nothing that is no word', () => {
    expect(termsIn(`— … ! ${'а'.repeat(50)}`)).toEqual([]);
    expect(termsIn('през 1903 г.')).toEqual(['пряз', '1903', 'г']);
  });
});

describe('what somebody looks for', () => {
  it('leaves out the small words, unless there is nothing else', () => {
    expect(termsAsked('жътва в полето ').map(({ terms }) => terms)).toEqual([['жътв'], ['пол']]);
    expect(termsAsked('на ').map(({ terms }) => terms)).toEqual([['на']]);
    expect(termsAsked(' … ')).toEqual([]);
  });

  it('may not be typed to its end', () => {
    expect(termsAsked('стара сним').map(({ isBegun }) => isBegun)).toEqual([false, true]);
    for (const whole of ['стара снимка ', '1903', 'ян']) {
      expect(termsAsked(whole).at(-1)?.isBegun, whole).toBe(false);
    }
  });

  it('has an end', () => {
    expect(termsAsked('едно две три четири пет шест седем осем девет десет')).toHaveLength(8);
  });
});

describe('the place in a text', () => {
  const TEXT = 'Тук е старата мелница. До нея живееха мелничарите, които мелеха брашно.';

  it('shows the words in whatever form they stand there', () => {
    expect(found(TEXT, 'стари мелници ')).toEqual(['старата', 'мелница']);
  });

  it('shows what begins like the last word while somebody is typing it', () => {
    expect(found(TEXT, 'бра')).toEqual(['брашно']);
    expect(found(TEXT, 'бра ')).toEqual([]);
  });
});

describe('a name in Latin letters', () => {
  const TEXT = 'Йорданка Иванова от Ковачевица, 1903 г.';

  it('is found in whatever way somebody writes it', () => {
    for (const typed of ['Ivanova', 'ivanov ', 'Yordanka', 'Jordanka', 'Kovachevitsa', 'kovach'])
      expect(found(TEXT, typed), typed).toHaveLength(1);
    expect(found(TEXT, 'Petrova')).toEqual([]);
  });

  it('is found among the sounds that are kept of a text', () => {
    const kept = soundsIn(TEXT);
    expect(new Set(kept).size).toBe(kept.length);
    expect(kept.length).toBeGreaterThan(4);
    const [asked] = termsAsked('Ivanova ');
    expect(asked?.terms.some((term) => kept.includes(term))).toBe(true);
    expect(termsAsked('иванова ')[0]?.terms.some((term) => kept.includes(term))).toBe(false);
  });

  it('is only a word like others in a text of which no sounds are kept', () => {
    const asked = asWritten(termsAsked('Ivanova'));
    expect(asked).toEqual([{ terms: ['ivanova'], isBegun: true }]);
    expect(extractFor(TEXT, asked).some(({ isFound }) => isFound)).toBe(false);
    expect(extractFor('Signed: Ivanova', asked).some(({ isFound }) => isFound)).toBe(true);
  });
});
