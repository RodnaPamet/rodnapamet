/** What a word can end with, what stands there instead, and how long the word has to be at least. */
type Ending = readonly [ending: string, instead: string, shortest: number];

/*
 * The light way of J. Savoy ("Searching strategies for the Bulgarian language", 2007): first the article goes, then the
 * plural, then the vowel of the gender. What is left need not be a word. It only has to be the same for all forms of one
 * word, and another one for other words.
 */
const ARTICLES: readonly Ending[] = [
  ['ът', '', 6],
  ['то', '', 6],
  ['те', '', 6],
  ['та', '', 6],
  ['ят', '', 5],
];

const PLURALS: readonly Ending[] = [
  // градове, боеве
  ['ове', '', 7],
  ['еве', 'й', 5],
  ['та', '', 6],
  // педагози, монаси
  ['зи', 'г', 6],
  ['си', 'х', 6],
  ['и', '', 5],
];

const VOWELS: readonly Ending[] = [
  ['ия', '', 5],
  ['ей', '', 5],
  ['я', '', 4],
  ['а', '', 4],
  ['о', '', 4],
  ['е', '', 4],
  ['и', '', 4],
];

/** болен is болна, старец is старци, and малък is малка: the vowel before the last letter comes and goes. */
const FLEETING = /(?<=\p{L}{3})(?:е(?=[нкц]$)|ъ(?=\p{L}$))/u;
/** големи is голям, and снегове is сняг. */
const SOFTENED = /е(?=\p{L}$)/u;
/** старци is старец and мелници is мелница, but войници is войник. */
const SOFT_END = /ц$/u;

/**
 * What all forms of a Bulgarian word have in common, for a word in small letters and in the spelling of today: "снимка",
 * "снимките" and "снимки" are all "снимк". Words in other letters stay as they are.
 */
export function stemOf(word: string): string {
  if (!/^\p{Script=Cyrillic}+$/u.test(word)) return word;
  const bare = [ARTICLES, PLURALS, VOWELS].reduce(without, word);
  return bare.replace(FLEETING, '').replace(SOFTENED, 'я').replace(SOFT_END, 'к');
}

function without(word: string, endings: readonly Ending[]): string {
  const found = endings.find(
    ([ending, , shortest]) => word.length >= shortest && word.endsWith(ending),
  );
  if (!found) return word;
  const [ending, instead] = found;
  return word.slice(0, -ending.length) + instead;
}
