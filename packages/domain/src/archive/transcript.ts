import { extractOf, wordsToFind, type ExtractPart, type WordsAsked } from './find.ts';
import type { MutedMoment } from './muting.ts';
import { MOST_READ, pageText } from './reading.ts';
import { clockOf } from './second.ts';

/** How much of a recording one page of its text holds, in seconds. */
export const SECONDS_ON_PAGE = 600;

/** What somebody can write down of one recording. In twelve hours nobody says more than this. */
export const MOST_SPOKEN = 700_000;

/** What everybody reads in the place of a line in which something is said that nobody shall hear. */
export const NOT_HEARD = '[…]';

/** A line of what is said in a recording. */
export interface SpokenLine {
  /** When somebody begins to say it. Nothing if the line does not tell. */
  readonly second: number | null;
  readonly text: string;
}

const TIME =
  /^\[?(?:(?<hours>\d{1,2}):(?=[0-5]\d:))?(?<minutes>\d{1,3}):(?<seconds>[0-5]\d)\]?(?:\s+|$)/u;

/** The line with the time before it, if it begins with one as "1:02:35" or "[2:35]". */
function timed(line: string): SpokenLine {
  const found = TIME.exec(line);
  if (!found) return { second: null, text: line };
  const { hours = '0', minutes = '0', seconds = '0' } = found.groups ?? {};
  const second = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  return { second, text: line.slice(found[0].length) };
}

/**
 * What is said in a recording between two seconds of it, line after line. Time does not go back: what looks like a time
 * before that of an earlier line, or outside of these seconds, is a part of what somebody says.
 */
export function spokenLines(text: string, from = 0, to = Infinity): readonly SpokenLine[] {
  let last = from;
  return text.split('\n').map((whole) => {
    const line = timed(whole);
    if (line.second === null || line.second < last || line.second >= to) {
      return { second: null, text: whole };
    }
    last = line.second;
    return line;
  });
}

const written = ({ second, text }: SpokenLine): string =>
  second === null ? text : `${clockOf(second)} ${text}`.trimEnd();

/** How many pages the text of a recording has, whether somebody has written anything on them or not. */
export const pagesOfSound = (seconds: number): number =>
  Math.max(1, Math.ceil(seconds / SECONDS_ON_PAGE));

/** From when to when one hears what stands on a page, of which the first is 1. */
export const secondsOfPage = (page: number, pages: number): readonly [from: number, to: number] => [
  (page - 1) * SECONDS_ON_PAGE,
  page < pages ? page * SECONDS_ON_PAGE : Infinity,
];

/** A page of what is said in several recordings, which are counted from 0. The last page of each has no end. */
export interface PageOfSounds {
  readonly part: number;
  readonly from: number;
  readonly to: number;
}

/** The pages of recordings that one hears one after another, as our server counts them: the first is at 0. */
export const pagesOfSounds = (seconds: readonly number[]): readonly PageOfSounds[] =>
  seconds.flatMap((end, part) => {
    const length = pagesOfSound(end);
    return Array.from({ length }, (_, page) => {
      const [from, to] = secondsOfPage(page + 1, length);
      return { part, from, to };
    });
  });

/** At which place among these pages stands what one hears at a second of a part. */
export const pageHeardAt = (
  pages: readonly PageOfSounds[],
  heard: { readonly part: number; readonly second: number },
): number =>
  Math.max(
    0,
    pages.findLastIndex(({ part, from }) => part === heard.part && from <= heard.second),
  );

/**
 * The pages of a text, each with the lines that begin in its ten minutes. Nothing tells when a line without a time is
 * said, so it stays behind the one before.
 */
export function pagesOfSpeech(text: string, seconds: number): readonly string[] {
  const pages = Array.from({ length: pagesOfSound(seconds) }, (): string[] => []);
  let at = 0;
  for (const line of spokenLines(text)) {
    at = Math.min(
      Math.floor((line.second ?? at * SECONDS_ON_PAGE) / SECONDS_ON_PAGE),
      pages.length - 1,
    );
    pages[at]?.push(written(line));
  }
  return pages.map((page) => pageText(page.join('\n')));
}

/** Lines of one page of which only the first may have a time. */
interface Together {
  readonly page: number;
  readonly begins: number | null;
  readonly from: number;
  readonly lines: SpokenLine[];
}

/**
 * The same pages without what is said while nobody shall hear it. It is as careful as it can: a line lasts until the
 * next one that has a time, and where a part of it is muted, all of it is left out.
 */
export function withoutMuted(
  pages: readonly string[],
  muted: readonly MutedMoment[],
): readonly string[] {
  const all: Together[] = [];
  for (const [page, text] of pages.entries()) {
    const [start, end] = secondsOfPage(page + 1, pages.length);
    if (text === '') continue;
    for (const [place, line] of spokenLines(text, start, end).entries()) {
      if (place === 0 || line.second !== null) {
        all.push({ page, begins: line.second, from: line.second ?? start, lines: [line] });
      } else all.at(-1)?.lines.push(line);
    }
  }
  const left = pages.map((): string[] => []);
  let silent: number | undefined;
  for (const [place, { page, begins, from, lines }] of all.entries()) {
    // Two lines with the same time are both said in that second.
    const to = Math.max(all[place + 1]?.from ?? Infinity, from + 1);
    const isHeard = muted.every((moment) => moment.to <= from || moment.from >= to);
    if (isHeard) left[page]?.push(...lines.map(written));
    else if (silent !== page) left[page]?.push(written({ second: begins, text: NOT_HEARD }));
    silent = isHeard ? undefined : page;
  }
  return left.map((lines) => fitting(pageText(lines.join('\n'))));
}

/** The marks for what is left out are longer than the shortest lines, so a full page may have no room for the last. */
const fitting = (page: string): string =>
  page.length <= MOST_READ ? page : page.slice(0, page.lastIndexOf('\n', MOST_READ));

/** Why the text of a recording cannot be kept. "line": the first one that is wrong, counted from 1. */
export interface WrongSpeech {
  readonly why: 'back' | 'full' | 'late' | 'long';
  readonly line: number;
}

/**
 * What is wrong in what somebody wrote down of a recording, or nothing. "back": a time that is earlier than the one
 * before. "late": it is behind the end, if we know how long the recording is. "full": there is more than somebody can
 * say in ten minutes, so the times are missing. "long": there is more than anybody can say.
 */
export function wrongOfSpeech(text: string, seconds: number | null): WrongSpeech | undefined {
  if (text.length > MOST_SPOKEN) return { why: 'long', line: 1 };
  const signs = new Map<number, number>();
  let last = 0;
  for (const [place, whole] of text.split('\n').entries()) {
    const said = timed(whole);
    const second = said.second ?? last;
    const line = place + 1;
    if (second < last) return { why: 'back', line };
    if (seconds !== null && second > seconds) return { why: 'late', line };
    const page = Math.floor(second / SECONDS_ON_PAGE);
    const length = (signs.get(page) ?? 0) + written(said).length + 1;
    if (length > MOST_READ) return { why: 'full', line };
    signs.set(page, length);
    last = second;
  }
  return undefined;
}

/** What one hears on a page of a recording that lasts so many seconds. */
export interface HeardOnPage {
  readonly seconds: number;
  readonly from: number;
  readonly to: number;
}

/**
 * The first line on a page whose time does not belong there, counted from 1: it is earlier than the one before, or of
 * another page. Everybody would read such a time as a part of what somebody says.
 */
export function strayTimeIn(text: string, { seconds, from, to }: HeardOnPage): number | undefined {
  // Something may begin in the last second of all.
  const end = to < seconds ? to : seconds + 1;
  const times = spokenLines(text, from, end);
  const stray = text
    .split('\n')
    .findIndex((line, place) => timed(line).second !== (times[place]?.second ?? null));
  return stray === -1 ? undefined : stray + 1;
}

/** The words of a page of it, as wordsToFind() gives them. Nobody looks for the times. */
export const spokenWords = (text: string, page: number, pages: number): string =>
  wordsToFind(
    spokenLines(text, ...secondsOfPage(page, pages))
      .map(({ text }) => text)
      .join('\n'),
  );

/** What is found in a recording. */
export interface SpokenExtract {
  /** From where one hears it. */
  readonly second: number;
  readonly extract: readonly ExtractPart[];
}

/** The line of a page in which most of what somebody looks for is said. */
export function spokenExtractOf(
  text: string,
  page: number,
  pages: number,
  asked: WordsAsked,
): SpokenExtract {
  const [from, to] = secondsOfPage(page, pages);
  let second = from;
  let best = { second, extract: extractOf('', asked), count: -1 };
  for (const line of spokenLines(text, from, to)) {
    second = line.second ?? second;
    const extract = extractOf(line.text, asked);
    const count = new Set(
      extract.filter(({ isFound }) => isFound).map((part) => wordsToFind(part.text)),
    ).size;
    if (count > best.count) best = { second, extract, count };
  }
  return { second: best.second, extract: best.extract };
}
