/**
 * No program that we know has learnt the letters ѣ and ѫ. In print from before 1945 it reads others in their place,
 * and nearly always the same ones, which could not stand there:
 *
 * - Inside a word nobody writes a large letter, so "цвЪтЬ" and "свБтъ" hold a ѣ. No word of that time begins with ъ
 *   either, for ъгъл was ѫгълъ. So "Ъхъ" is ѣхъ.
 * - No syllable has ж between two consonants, so "пжть" and "джбъ" hold a ѫ. The exception is "утвърждение", where
 *   ър is the syllable.
 */
const NOT_LARGE = /(?<=[а-яѣѫѭіѐѝ])[ЪЬБВ](?![А-ЯѢѪ])|(?<!\p{L})[ЪЬ](?=[а-яѣѫѭіѐѝ])/gu;
const NOT_ZH =
  /(?<=[бвгдзйклмнпрстфхцчшщ]|(?<!\p{L})ж)(?<![ъь][лр])ж(?=[бвгджзйклмнпрстфхцчшщ]|(?!\p{L}))/giu;

const WORD = /\p{L}+/gu;
/** It ends in a consonant and a sign that nobody writes there today. */
const OLD_WORD = /[бвгджзйклмнпрстфхцчшщ][ъь](?!\p{L})/giu;
/** In old print about every fourth word is one. Text of today has none, or a few that it quotes. */
const OLD_SHARE = 1 / 20;

/** What a program has read, with the old letters back where it has read others. Text of today comes back unchanged. */
export function withOldLetters(text: string): string {
  if (countOf(OLD_WORD, text) <= countOf(WORD, text) * OLD_SHARE) return text;
  return text.replace(NOT_LARGE, 'ѣ').replace(NOT_ZH, (letter) => (letter === 'ж' ? 'ѫ' : 'Ѫ'));
}

function countOf(what: RegExp, text: string): number {
  return [...text.matchAll(what)].length;
}
