/**
 * The spelling of the American Board on Geographic Names, in which GeoNames has the former names:
 * Bulgarian names of old maps, letter by letter.
 */
const LETTERS: Readonly<Record<string, string>> = {
  ...{ sht: 'щ', dzh: 'дж', zh: 'ж', kh: 'х', ts: 'ц', ch: 'ч', sh: 'ш', yu: 'ю', ya: 'я' },
  // The old letter ѣ, of which nobody can tell here whether it became я or е, and е at the beginning.
  ye: 'е',
  ...{ a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', y: 'й', k: 'к', l: 'л' },
  ...{ m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', ŭ: 'ъ' },
  ...{ '’': 'ь', "'": 'ь' },
};

const LETTER = new RegExp(Object.keys(LETTERS).join('|'), 'gu');
const NAME = new RegExp(`^(?:${Object.keys(LETTERS).join('|')})+$`, 'u');
/** Signs that somebody wrote the name in another way: Choumla, Philippopolis, Gotse Delčev. */
const OTHER_WAYS = /ou|ph|th|ck|sch|’$/u;

/** The Turkish word for a village at the end of a name, in all its spellings. */
const VILLAGE = /(?<=^|[а-я]{2})кь?(?:ио|ьо|йо|о|ю)[ий]$/u;

/** Words that are no names by themselves. In old Bulgarian lists they stand in small letters. */
const COMMON = new Set(
  'баир баня бунар бунари гара дере дол извор кале камък кладенец колиба колиби кория кьой кюприя махала махле мост орман пазар поле река рид село тепе хан хисар чаир чешма чешме чифлик юрт'.split(
    ' ',
  ),
);

/** A former name in Cyrillic letters, or nothing if it is not written in the American spelling. */
export function fromAmerican(name: string): string | undefined {
  const words = name.normalize('NFC').toLowerCase().split(/[ -]+/u);
  if (!words.every((word) => NAME.test(word) && !OTHER_WAYS.test(word))) return undefined;
  return withCapitals(
    words.map((word) =>
      word
        .replace(LETTER, (letter) => LETTERS[letter] ?? letter)
        // Bulgarian writes no doubled letters here, but the clerks of the armies did.
        .replace(/([^аеиоунъ])\1/gu, '$1')
        .replace(VILLAGE, 'кьой'),
    ),
  );
}

/** Ески Джумая, but Осман пазар. */
export function withCapitals(words: readonly string[]): string {
  return words
    .map((word, at) =>
      at > 0 && COMMON.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}
