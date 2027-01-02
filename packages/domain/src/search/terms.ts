import { extractWith, formsAsked, formsIn, type ExtractPart } from '../archive/find.ts';
import { heardAs, isHeard, isLatin } from './heard.ts';
import { stemOf } from './stem.ts';

/** A book says more words than this only once or twice, and nobody finds it by them. */
const MOST_TERMS = 20_000;
/** What is longer is no word. */
const LONGEST_TERM = 40;

/**
 * The words of a text as the search in the whole archive keeps them: each once, and all forms of it as one. What stands
 * there most often comes first, in case there is no room for all.
 */
export function termsIn(text: string): readonly string[] {
  const times = new Map<string, number>();
  for (const form of formsIn(text).flat()) {
    const term = stemOf(form);
    if (term.length <= LONGEST_TERM) times.set(term, (times.get(term) ?? 0) + 1);
  }
  return [...times]
    .toSorted(([, one], [, other]) => other - one)
    .slice(0, MOST_TERMS)
    .map(([term]) => term);
}

/** The same as it sounds, for what somebody may type in Latin letters. */
export const soundsIn = (text: string): readonly string[] => [
  ...new Set(formsIn(text).flatMap((forms) => forms.flatMap(heardAs))),
];

/** One of the words that somebody looks for. */
export interface TermAsked {
  /** What it can be. One of them has to be there. */
  readonly terms: readonly string[];
  /** Whether more may follow, because they may still be typing it. */
  readonly isBegun: boolean;
}

/** Nobody needs more words to find something. The rest are not looked at. */
const MOST_ASKED = 8;
/** Of a word with fewer letters too many others begin the same. */
const FEWEST_LETTERS = 3;

/** What somebody looks for in the whole archive. */
export const termsAsked = (typed: string): readonly TermAsked[] =>
  formsAsked(typed)
    .slice(0, MOST_ASKED)
    .map((forms, place, all) => ({
      terms: [
        ...new Set(
          forms.flatMap((form) => [stemOf(form), ...(isLatin(form) ? heardAs(form) : [])]),
        ),
      ],
      isBegun:
        place === all.length - 1 &&
        /[\p{L}\p{M}]$/u.test(typed) &&
        forms.every(({ length }) => length >= FEWEST_LETTERS),
    }));

/** For texts of which soundsIn() was not kept. */
export const asWritten = (asked: readonly TermAsked[]): readonly TermAsked[] =>
  asked.map(({ terms, isBegun }) => ({
    terms: terms.filter((term) => !isHeard(term)),
    isBegun,
  }));

/** The place in a text where most of these words stand together. */
export function extractFor(text: string, asked: readonly TermAsked[]): readonly ExtractPart[] {
  const hears = asked.some(({ terms }) => terms.some(isHeard));
  return extractWith(text, (forms) => {
    const stems = forms.flatMap((form) => [stemOf(form), ...(hears ? heardAs(form) : [])]);
    return asked.flatMap(({ terms, isBegun }, which) =>
      terms.some((term) => stems.some((stem) => (isBegun ? stem.startsWith(term) : stem === term)))
        ? [which]
        : [],
    );
  });
}
