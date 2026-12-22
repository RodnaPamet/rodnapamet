import { toModernSpelling } from './modern.ts';

const pairs = (cyrillic: string, latin: string): Readonly<Record<string, string>> => {
  const spellings = latin.split(' ');
  return Object.fromEntries(cyrillic.split(' ').map((letter, at) => [letter, spellings[at] ?? '']));
};

/** The official system, from the Transliteration Act of 2009. */
const OFFICIAL = pairs(
  'а б в г д е ж з и й к л м н о п р с т у ф х ц ч ш щ ъ ь ю я',
  'a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sht a y yu ya',
);

/** Bulgarian text in Latin letters, as in passports. The old spelling is read as the new one. */
export function toLatin(text: string): string {
  return toModernSpelling(text).replace(/\p{Script=Cyrillic}+/gu, (word) => {
    // The Act keeps the usual name of the country.
    if (/^българия$/iu.test(word)) return withCapitals(word, 'bulgaria');
    return withCapitals(word, spell(word, OFFICIAL));
  });
}

/** How Bulgarian names were written abroad, in documents of other countries and times. */
const ABROAD: readonly Readonly<Record<string, string>>[] = [
  { ъ: 'u' }, // Until 2009, and in many passports since.
  // French, German, and the system of libraries.
  pairs('ж й у ц ч ш щ ъ ю я', 'j i ou tz tch ch cht u iou ia'),
  pairs('в ж з й х ц ч ш щ ъ ю я', 'w sch s j ch z tsch sch scht a ju ja'),
  pairs('ж й ц ч ш щ ъ ю я', 'ž j c č š št ă ju ja'),
];

/** Ways in which a Bulgarian name may be found in Latin letters, the official one first. */
export function latinSpellings(name: string): string[] {
  const official = toLatin(name);
  const modern = toModernSpelling(name);
  const others = ABROAD.map((letters) =>
    modern.replace(/\p{Script=Cyrillic}+/gu, (word) =>
      withCapitals(word, spell(word, { ...OFFICIAL, ...letters })),
    ),
  );
  const all = [official, ...others];
  // Emigrants before the war wrote Petroff and Nedeff.
  const withOff = all.map((spelling) => spelling.replace(/(?<=[oe])[vw]\b/gu, 'ff'));
  return [...new Set([...all, ...withOff])];
}

function spell(word: string, letters: Readonly<Record<string, string>>): string {
  const small = word.toLowerCase().replace(/ия$/u, 'иа');
  return [...small].map((letter) => letters[letter] ?? letter).join('');
}

/** ЖЕКОВ is ZHEKOV and Жеков is Zhekov. A name with a hyphen is two words here. */
function withCapitals(original: string, latin: string): string {
  const first = original.charAt(0);
  if (first === first.toLowerCase()) return latin;
  if (original.length > 1 && original === original.toUpperCase()) return latin.toUpperCase();
  return latin.charAt(0).toUpperCase() + latin.slice(1);
}
