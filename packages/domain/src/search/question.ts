import { soundsTyped } from './typed.ts';

/** One way to understand what somebody typed. */
export interface Reading {
  /** How the name sounds, or its beginning. */
  readonly sounds: readonly string[];
  /** How the shortened words before it begin, as "В." in "В. Търново". */
  readonly before: readonly (readonly string[])[];
  /** Municipalities, regions or countries in which the place must lie. */
  readonly within: readonly (readonly string[])[];
  /** Nothing says where the name ends, as in "Изгрев Бургас". */
  readonly isGuess: boolean;
}

export interface Question {
  /** What the words before the name say: "гр. Елена" is a town and "с. Елена" a village. */
  readonly isTown: boolean | null;
  readonly readings: readonly Reading[];
}

/** Longer than any name with its municipality and region. */
export const LONGEST_QUESTION = 100;

/** A municipality, a region and a country. */
const MOST_AREAS = 3;

const TOWNS = new Set(['гр', 'град', 'gr', 'grad', 'town']);
const VILLAGES = new Set(['с', 'село', 's', 'selo', 'village']);
const AREAS = new Set(
  (
    'общ община обш обл област район ' +
    'obsht obshtina obsh obst obl oblast municipality region district'
  ).split(' '),
);

/** Reads what somebody typed to find a place: a name, perhaps with what it is and where it lies. */
export function readQuestion(typed: string): Question {
  const parts = typed
    .slice(0, LONGEST_QUESTION)
    .normalize('NFC')
    .toLowerCase()
    .split(/[,;()/]|\s\p{Pd}\s/u)
    .flatMap(splitByAreas);
  const [first, ...others] = parts.filter(({ isArea }) => !isArea);
  const written = withoutKind(first?.words ?? []);
  const within = [...parts.filter(({ isArea }) => isArea), ...others]
    .slice(0, MOST_AREAS)
    .map(({ words }) => soundsOfAll(withoutShortened(withoutKind(words).words)));
  return {
    isTown: written.isTown,
    readings: [
      ...readingsOf(written.words, within, false),
      ...guesses(written.words).flatMap(([name, where]) =>
        readingsOf(name, [...within, soundsOfAll(withoutShortened(where))], true),
      ),
    ],
  };
}

interface Part {
  /** A shortened word keeps its dot. */
  readonly words: readonly string[];
  /** "общ. Котел": it says where, not what. */
  readonly isArea: boolean;
}

/** "Изгрев общ. Царево обл. Бургас" has three parts, although no comma stands between them. */
function splitByAreas(text: string): Part[] {
  const parts: { words: string[]; isArea: boolean }[] = [{ words: [], isArea: false }];
  for (const word of text.match(/[\p{L}\p{M}\p{N}'’]+\.?/gu) ?? []) {
    if (AREAS.has(bare(word))) parts.push({ words: [], isArea: true });
    // A number is a postal code.
    else if (/\p{L}/u.test(word)) parts.at(-1)?.words.push(word);
  }
  return parts.filter(({ words }) => words.length > 0);
}

function withoutKind(words: readonly string[]): Pick<Question, 'isTown'> & Pick<Part, 'words'> {
  const [first = '', ...rest] = words;
  const isTown = TOWNS.has(bare(first));
  if (rest.length === 0 || !(isTown || VILLAGES.has(bare(first)))) return { isTown: null, words };
  return { isTown, words: rest };
}

function bare(word: string): string {
  return word.replace(/ъ?\.?$/u, '');
}

function readingsOf(
  words: readonly string[],
  within: Reading['within'],
  isGuess: boolean,
): Reading[] {
  const plain = { sounds: soundsOfAll(words), before: [], within, isGuess };
  const rest = withoutShortened(words);
  if (rest.length === words.length) return [plain];
  const before = words.slice(0, -rest.length).map((word) => soundsTyped(word));
  return [plain, { sounds: soundsOfAll(rest), before, within, isGuess }];
}

/** "Търново" of "В. Търново". If all are shortened, all stay. */
function withoutShortened(words: readonly string[]): readonly string[] {
  return words.slice(
    Math.max(
      0,
      words.findIndex((word) => !isShortened(word)),
    ),
  );
}

/** "Ген." says so by its dot. Of two letters or one there is no name. */
function isShortened(word: string): boolean {
  return word.endsWith('.') || word.length <= 2;
}

function soundsOfAll(words: readonly string[]): string[] {
  return soundsTyped(words.join(' '));
}

/** Where a name may end, if what follows says where the place lies. */
function guesses(words: readonly string[]): [name: readonly string[], where: readonly string[]][] {
  return [1, 2, 3]
    .filter((count) => count < words.length)
    .map((count) => [words.slice(0, -count), words.slice(-count)]);
}
