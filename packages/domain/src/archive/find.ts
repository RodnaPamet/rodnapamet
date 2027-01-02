import { modernForms } from '../orthography/modern.ts';
import { paragraphsOf } from './paragraphs.ts';

/** As long as what somebody types to find a page can be. */
export const LONGEST_SEARCH = 100;

/**
 * The words that somebody looks for, and of each the ways in which it can stand among those of wordsToFind(). It has a
 * space before it, and one behind it if nothing may follow.
 */
export type WordsAsked = readonly (readonly string[])[];

/** A part of an extract. */
export interface ExtractPart {
  readonly text: string;
  /** Whether it is one of the words that somebody looks for. */
  readonly isFound: boolean;
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
/** "в", "от", "се". */
const SMALL_WORD = /^\p{L}{1,2}$/u;
/** Of a real word there are fewer. */
const MOST_FORMS = 8;
/** Half of a page begins with a given letter, so what is as short as this has to be the whole word. */
const SHORT = 2;

/** Everything but the one of й, which is a letter of its own. */
const MARKS = /(?!(?<=и)\u0306)\p{M}/giu;

const formsOf = (word: string): readonly string[] =>
  modernForms(word.normalize('NFD').replace(MARKS, '')).slice(0, MOST_FORMS);

/**
 * The words of a page as one looks for them: each once, in small letters and in the spelling of today. A word of old
 * print whose spelling of today nobody can tell for sure stands there in each that it can have.
 */
export function wordsToFind(text: string): string {
  const forms = new Set(formsIn(text).flat());
  return forms.size === 0 ? '' : ` ${[...forms].join(' ')} `;
}

/** Each word of a text, in every way in which it can be written today. */
export const formsIn = (text: string): readonly (readonly string[])[] =>
  (wholeText(text).match(WORD) ?? []).map(formsOf);

/**
 * What somebody typed to find a page. The end of a word may be missing, so "Елен" finds "Еленски". The smallest words
 * stand on every page, so they only count if there is nothing else.
 */
export const wordsAsked = (typed: string): WordsAsked =>
  formsAsked(typed).map((forms) =>
    forms.map((form) => (form.length > SHORT ? ` ${form}` : ` ${form} `)),
  );

/** The words that count of what somebody typed, each in every way in which it can be written today. */
export function formsAsked(typed: string): readonly (readonly string[])[] {
  const all = [...new Set(typed.match(WORD))];
  const large = all.filter((word) => !SMALL_WORD.test(word));
  return (large.length > 0 ? large : all).map(formsOf);
}

const BEFORE = 60;
const LENGTH = 220;

interface Found {
  readonly start: number;
  readonly end: number;
  /** Which of the words asked for it can be. */
  readonly words: readonly number[];
}

/** The place on a page where most of what somebody looks for stands together, with the words around it. */
export const extractOf = (text: string, asked: WordsAsked): readonly ExtractPart[] =>
  extractWith(text, (forms) =>
    asked.flatMap((ways, which) =>
      ways.some((way) => forms.some((form) => ` ${form} `.startsWith(way))) ? [which] : [],
    ),
  );

/** The same for another way to tell which of the words asked for a word of the page is, from the ways to write it today. */
export function extractWith(
  text: string,
  whichOf: (forms: readonly string[]) => readonly number[],
): readonly ExtractPart[] {
  const whole = wholeText(text);
  const found = [...whole.matchAll(WORD)].flatMap(({ 0: word, index: start }): Found[] => {
    const words = whichOf(formsOf(word));
    return words.length > 0 ? [{ start, end: start + word.length, words }] : [];
  });
  const start = bestPlace(found);
  const from = start <= BEFORE ? 0 : beginOfWord(whole, start - BEFORE, start);
  const to = from + LENGTH >= whole.length ? whole.length : endOfWord(whole, from + LENGTH, start);

  const parts: ExtractPart[] = [];
  let at = from;
  const goTo = (end: number, isFound: boolean) => {
    const before = !isFound && at === from && from > 0 ? '…' : '';
    const after = !isFound && end === to && to < whole.length ? '…' : '';
    const text = `${before}${whole.slice(at, end)}${after}`;
    if (text !== '') parts.push({ text, isFound });
    at = end;
  };
  for (const { start: begin, end } of found) {
    if (begin < from || begin >= to) continue;
    goTo(begin, false);
    goTo(Math.min(end, to), true);
  }
  goTo(to, false);
  return parts;
}

/** A page in one line, with the words whole that it divides. */
const wholeText = (text: string): string => paragraphsOf(text).join(' ').replaceAll('\n', ' ');

/** Where the words begin of which most fit into one extract. */
function bestPlace(found: readonly Found[]): number {
  let best = { start: 0, count: 0 };
  for (const [index, { start, words }] of found.entries()) {
    const together = new Set(words);
    for (const next of found.slice(index + 1, index + LENGTH)) {
      if (next.end > start + LENGTH - BEFORE) break;
      for (const word of next.words) together.add(word);
    }
    if (together.size > best.count) best = { start, count: together.size };
  }
  return best.start;
}

/** So that no extract begins or ends within a word, unless the word is longer than all of it. */
function beginOfWord(text: string, from: number, latest: number): number {
  const space = text.slice(from - 1, latest).indexOf(' ');
  return space === -1 ? latest : from + space;
}

function endOfWord(text: string, to: number, earliest: number): number {
  const space = text.slice(earliest, to + 1).lastIndexOf(' ');
  return space < 1 ? to : earliest + space;
}
