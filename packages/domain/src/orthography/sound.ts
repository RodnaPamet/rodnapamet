import { toLatin } from './latin.ts';

/** The languages whose letters can be read here. */
export const NAME_LANGUAGES = ['bg', 'tr', 'el', 'ro', 'mk', 'sr', 'uk', 'sq'] as const;
export type NameLanguage = (typeof NAME_LANGUAGES)[number];

/**
 * A name as it sounds, in plain letters and without spaces, for comparing names across languages and
 * centuries. "Ортакьой", "Orta-köy" and "ORTAKIOI" are one. It is nothing to show to anybody.
 */
export function soundOf(name: string, language: NameLanguage): string {
  const words = LETTERS[language](name.normalize('NFC')).split(/[\s\p{Pd}]+/u);
  return words
    .map(plain)
    .join('')
    .replace(/(.)\1+/gu, '$1');
}

/**
 * The sounds that a written name can stand for, when nobody says in which language it is. It is read
 * in each language that uses its letters, because "Eski Cuma" is no Bulgarian spelling.
 */
export function soundsOf(written: string): string[] {
  const languages: NameLanguage[] = /\p{Script=Greek}/u.test(written)
    ? ['el']
    : /\p{Script=Cyrillic}/u.test(written)
      ? ['bg', 'mk', 'uk']
      : ['bg', 'tr', 'ro', 'sq'];
  const sounds = languages.map((language) => soundOf(written, language));
  return [...new Set(sounds)].filter((sound) => sound !== '');
}

/** Spells a name with the letters of the official Bulgarian transliteration, more or less. */
const LETTERS: Readonly<Record<NameLanguage, (name: string) => string>> = {
  bg: (name) => spelled(toLatin(name).toLowerCase(), LIBRARIES),
  tr: (name) => spelled(name.toLocaleLowerCase('tr'), TURKISH),
  el: (name) => spelled(withoutAccents(name.toLowerCase()), GREEK),
  ro: (name) => spelled(name.toLowerCase(), ROMANIAN),
  mk: (name) => inBulgarianLetters(name, SOUTHERN),
  sr: (name) => inBulgarianLetters(name, SOUTHERN),
  uk: (name) => inBulgarianLetters(name, UKRAINIAN),
  sq: (name) => spelled(name.toLowerCase(), ALBANIAN),
};

function inBulgarianLetters(name: string, letters: Letters): string {
  return toLatin(spelled(name.toLowerCase(), letters));
}

type Letters = readonly (readonly [letters: string, sound: string])[];

/** Latin letters with signs, as libraries, the maps of the Americans and our neighbours write them. */
const LIBRARIES: Letters = [
  ['ŭ', 'a'],
  ['ă', 'a'],
  ['š', 'sh'],
  ['č', 'ch'],
  ['ž', 'zh'],
  ['c(?!h)', 'ts'],
];

/** As Bulgarians wrote what they heard: Kırcaali is Кърджали, Mestanlı is Местанли. */
const TURKISH: Letters = [
  ['ı(?!\\p{L})', 'i'],
  ['ı', 'a'],
  ['c', 'dzh'],
  ['ç', 'ch'],
  ['ş', 'sh'],
  ['ğ', 'g'],
  ['(?<=\\p{L})ö', 'yo'],
  ['ü', 'yu'],
];

const GREEK: Letters = [
  ['ου', 'u'],
  ['αι', 'e'],
  ['[εο]ι', 'i'],
  ['(?<=[αε])υ', 'v'],
  ['μπ', 'b'],
  ['ντ', 'd'],
  ['γ[κγ]', 'g'],
  ['τζ', 'dzh'],
  ...([...'αβγδεζηθικλμνξοπρσςτυφχψω'] as const).map(
    (letter, at) =>
      [letter, 'a v g d e z i t i k l m n ks o p r s s t i f h ps o'.split(' ')[at] ?? ''] as const,
  ),
];

const ROMANIAN: Letters = [
  ['ch(?=[ei])', 'k'],
  ['ci(?=[aou])|c(?=[ei])', 'ch'],
  ['gi(?=[aou])|g(?=[ei])', 'dzh'],
  ['gh', 'g'],
  ['ea', 'ia'],
  ['c(?!h)', 'k'],
  ['[șş]', 'sh'],
  ['[țţ]', 'ts'],
  ['[ăâî]', 'a'],
];

/** The Macedonian and the Serbian alphabet differ, but no letter stands for two sounds. */
const SOUTHERN: Letters = [
  ["['’]", 'ъ'],
  ['ј', 'й'],
  ['љ', 'ль'],
  ['њ', 'нь'],
  ['ѓ', 'гь'],
  ['ќ', 'кь'],
  ['ѕ', 'дз'],
  ['[џђ]', 'дж'],
  ['ћ', 'ч'],
  ['ьа', 'я'],
  ['ьу', 'ю'],
];

const UKRAINIAN: Letters = [
  ['[ії]', 'и'],
  ['є', 'е'],
  ['ґ', 'г'],
  ['ь(?!о)', ''],
];

const ALBANIAN: Letters = [
  ['c', 'ts'],
  ['ç', 'ch'],
  ['xh', 'dzh'],
  ['x', 'dz'],
  ['q', 'ki'],
  ['gj', 'gi'],
  ['ë(?!\\p{L})', ''],
  ['ë', 'a'],
  ['y', 'yu'],
  ['j', 'y'],
  ['dh', 'd'],
  ['th', 't'],
];

function spelled(name: string, letters: Letters): string {
  return letters.reduce(
    (text, [letter, sound]) => text.replace(new RegExp(letter, 'gu'), sound),
    name,
  );
}

/** Spellings between which nobody hears a difference, or not enough of one to go by. */
const ONE_SOUND: Letters = [
  ['[^a-z]', ''],
  ['kh', 'h'],
  ['tch', 'ch'],
  ['tz', 'ts'],
  ['dj', 'dzh'],
  ['ou', 'u'],
  ['j', 'zh'],
  ['w', 'v'],
  ['y', 'i'],
  // The Turkish word for a village, which people hear and write in every way.
  ['ki?[ou]i$', 'kioi'],
];

function plain(word: string): string {
  return spelled(withoutAccents(word), ONE_SOUND);
}

function withoutAccents(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '');
}
