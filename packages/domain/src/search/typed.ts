import { soundOf, soundsOf } from '../orthography/sound.ts';

/**
 * Every sound that a typed name can stand for. Nobody says how they write: in the spelling of today
 * or before 1945, or in Latin letters as in a passport, on a telephone, in Germany or in France.
 */
export function soundsTyped(typed: string): string[] {
  const text = typed.normalize('NFC').toLowerCase();
  const readings = /\p{Script=Cyrillic}/u.test(text)
    ? [...new Set([text, text.replaceAll('ѣ', 'е'), text.replaceAll('ѣ', 'я')])].flatMap(soundsOf)
    : [...soundsOf(text), ...FOREIGN.map((letters) => soundOf(read(text, letters), 'bg'))];
  return [...new Set(readings)].filter((sound) => sound !== '');
}

type Letters = readonly (readonly [letters: string, meaning: string])[];

const FOREIGN: readonly Letters[] = [
  // On a telephone 4 and 6 look like "ч" and "ш", which begin their names, and "q" looks like "я".
  [
    ['4', 'ch'],
    ['6', 'sh'],
    ['q', 'ya'],
    ['x', 'h'],
    ['(?<=[^aeiou\\s])y(?=[^aeiou\\s])', 'a'],
  ],
  // German.
  [
    ['tsch', 'ch'],
    ['sch', 'sh'],
    ['j', 'y'],
    ['z', 'ts'],
  ],
  // French.
  [
    ['(?<!t)ch', 'sh'],
    ['ph', 'f'],
  ],
];

function read(text: string, letters: Letters): string {
  return letters.reduce(
    (sofar, [letter, meaning]) => sofar.replace(new RegExp(letter, 'gu'), meaning),
    text,
  );
}
