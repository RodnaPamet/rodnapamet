import { soundOf, soundsOf } from '../orthography/sound.ts';

/** No word of a text begins like this, so a sound is never taken for a word. */
const MARK = '~';

/**
 * A word as it sounds, for whoever types Bulgarian names in Latin letters: "Ivanova" finds "Иванова", and so does
 * "Ivanov". Between the names of a man and of a woman there is a vowel, so a last one counts only in short words. Our
 * emigrants wrote "Petroff".
 */
const heard = (sound: string): string =>
  MARK + sound.replace(/f$/u, 'v').replace(/(?<=^.{4,})[aeiou]$/u, '');

/** The sounds of a word that somebody types or that stands in a text. Nothing for numbers and for other letters. */
export function heardAs(word: string): readonly string[] {
  const sounds = /^\p{Script=Cyrillic}+$/u.test(word)
    ? // Before 2009 passports had "Dimitur" for what is "Dimitar" now.
      [word, word.replaceAll('ъ', 'у')].map((way) => soundOf(way, 'bg'))
    : isLatin(word)
      ? soundsOf(word)
      : [];
  return [...new Set(sounds.filter((sound) => sound !== '').map(heard))];
}

export const isLatin = (word: string): boolean => /^[\p{Script=Latin}\p{M}]+$/u.test(word);

export const isHeard = (term: string): boolean => term.startsWith(MARK);
