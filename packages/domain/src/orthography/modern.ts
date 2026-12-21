import { CHANGING_ROOTS, EXCEPTIONS, STEADY_ROOTS } from './lexicon.ts';

const WORD = /[\p{Script=Cyrillic}\p{M}]+/gu;
const OLD_LETTER = /[ѣѫѭ]|ъ$|ь(?!о)/u;
const SOFT_NEXT = /^[^аеиоуъюяѣѫѭь]*[еиѣьюя]|^[^аеиоуъюяѣѫѭ]*[чжшщй]/u;
/** One-syllable nouns whose stress moves to the article: снѣгъ is сняг, but снѣгътъ is снегът. */
const MOVING_STRESS = /(?:брѣг|грѣх|свѣт|смѣх|снѣг|цвѣт)(?:а|ътъ)$/u;

/**
 * Bulgarian text in today's spelling. Text that is already in today's spelling comes back unchanged,
 * so this can be applied to anything.
 */
export function toModernSpelling(text: string): string {
  return text.replace(WORD, (word, offset: number) => {
    const small = word.toLowerCase();
    if (small === 'съ' || small === 'въ') {
      const next = /^[\s\p{P}]*(\p{L})/u.exec(text.slice(offset + word.length))?.[1];
      return likeOriginal(word, preposition(small, next?.toLowerCase()));
    }
    return OLD_LETTER.test(small) || isException(small)
      ? likeOriginal(word, modernWord(small))
      : word;
  });
}

/**
 * Every spelling of today that the old word can stand for, the most likely first. For search: with
 * the stress unknown, бѣлъ may be бял or бел.
 */
export function modernForms(word: string): string[] {
  const small = word.normalize('NFC').toLowerCase();
  const plain = small.replace(/ъ$/u, '').replace(/ь(?!о)/gu, '');
  let forms = [''];
  for (const letter of plain) {
    const readings = (READINGS[letter] ?? [letter]).slice(0, forms.length < MOST_FORMS ? 2 : 1);
    forms = forms.flatMap((form) => readings.map((reading) => form + reading));
  }
  const prepositions = small === 'съ' || small === 'въ' ? [preposition(small, small.at(0))] : [];
  return [...new Set([modernWord(small), ...forms, ...prepositions])];
}

/** No real word comes near this. It keeps a made-up one from filling the memory. */
const MOST_FORMS = 64;

const READINGS: Readonly<Record<string, readonly string[]>> = {
  ѣ: ['е', 'я'],
  ѫ: ['ъ', 'а'],
  ѭ: ['я'],
};

/** "с" and "в" become "със" and "във" before a word that starts with the same or a similar sound. */
function preposition(word: 'съ' | 'въ', next: string | undefined): string {
  if (word === 'съ') return next === 'с' || next === 'з' ? 'със' : 'с';
  return next === 'в' || next === 'ф' ? 'във' : 'в';
}

const PREFIXES = Object.entries(EXCEPTIONS)
  .filter(([old]) => old.endsWith('*'))
  .map(([old, modern]) => [old.slice(0, -1), modern] as const)
  .toSorted(([a], [b]) => b.length - a.length);

function findPrefix(word: string) {
  return PREFIXES.find(([old]) => word.startsWith(old));
}

const isException = (word: string) => word in EXCEPTIONS || findPrefix(word) !== undefined;

function modernWord(word: string): string {
  const whole = EXCEPTIONS[word];
  if (whole !== undefined) return whole;
  const prefix = findPrefix(word);
  if (prefix) return prefix[1] + byRules(word.slice(prefix[0].length));
  return byRules(word);
}

function byRules(word: string): string {
  return word
    .replaceAll('ѣ', (_, at: number) => readYat(word, at))
    .replace(/ѫ(?=(?:тъ)?$)/u, 'а') // четѫ and четѫтъ: чета, четат
    .replaceAll('ѫ', 'ъ')
    .replaceAll('ѭ', 'я')
    .replace(/ъ$/u, '')
    .replace(/ь(?!о)/gu, '');
}

function readYat(word: string, at: number): 'е' | 'я' {
  const holds = (root: string) => {
    const start = word.indexOf(root);
    return start !== -1 && start + root.indexOf('ѣ') === at;
  };
  if (STEADY_ROOTS.some(holds)) return 'я';
  const rest = word.slice(at + 1);
  // Past tenses: бѣхъ, видѣхме, четѣха.
  if (/^х(?:ъ|а|ме|те)$/u.test(rest)) return 'я';
  if (rest === '' || SOFT_NEXT.test(rest) || MOVING_STRESS.test(word)) return 'е';
  return CHANGING_ROOTS.some(holds) ? 'я' : 'е';
}

/** Gives the new word the capitals of the old one: Ѣ, ѢД and ѢДА each keep their look. */
function likeOriginal(original: string, modern: string): string {
  if (original === original.toLowerCase()) return modern;
  if (original.length > 1 && original === original.toUpperCase()) return modern.toUpperCase();
  const letters = [...original];
  return [...modern]
    .map((letter, at) => (isCapital(letters[at]) ? letter.toUpperCase() : letter))
    .join('');
}

const isCapital = (letter = '') => letter !== letter.toLowerCase();
