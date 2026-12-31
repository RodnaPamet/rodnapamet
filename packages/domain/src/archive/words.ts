import { needsCalendar, wrongOfDate } from './when.ts';
import { CENTURIES, DECADES, EVENTS, MONTHS, PARTS_OF_CENTURY, SEASONS } from './date-words.ts';

/**
 * Reads when something is from, as people say it: "около 1935", "преди войната", "лятото на 1903 г.", "the
 * thirties". It answers in the notation of ItemDate. Several answers mean that the words can mean several times,
 * for example because there was more than one war, and somebody has to be asked. None means that it is not
 * understood, and then the words are kept as they are.
 */
export function readDate(text: string): readonly string[] {
  const words = plain(text);
  const whole = readWhole(words);
  const { from = '', to = '' } = BETWEEN.exec(words)?.groups ?? {};
  return (whole.length > 0 ? whole : joined(readWhole(from), readWhole(to))).filter(isThere);
}

/** Whether there was such a day. "Before" a time that has no beginning is no time either. */
const isThere = (edtf: string): boolean => {
  const calendar = needsCalendar(edtf) ? 'gregorian' : null;
  return wrongOfDate({ edtf, calendar }, '9999-12-31') !== 'written';
};

/** Small letters, one kind of dash, and nothing that only makes a sentence of it. */
const plain = (text: string): string =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replaceAll(/[‐-―−]/gu, '-')
    .replaceAll(/["„“”«»()[\],;]/gu, ' ')
    .replaceAll(/(?<=\d)\s*(?:година|години|годината|год\.?|г\.?)(?![\p{L}\p{N}])/gu, ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim();

const BETWEEN =
  /^(?:(?:между|between) (?<from>.+) (?:и|and) |(?:от|from) (?<from>.+) (?:до|to|until) |(?<from>\d{4}) ?[-/] ?(?=\d{4}$))(?<to>.+)$/u;

/** Everything but a time between two others. */
function readWhole(words: string): readonly string[] {
  for (const { said, means } of HEDGES) {
    if (!words.startsWith(`${said} `)) continue;
    const times = readTime(words.slice(said.length + 1));
    return times.map(means);
  }
  if (words.endsWith('?')) return readTime(words.slice(0, -1).trim()).map(doubted('?'));
  return readTime(words);
}

/** A doubt belongs to one time. Of a time with two ends nobody knows which end it is about. */
const doubted =
  (doubt: '?' | '~') =>
  (time: string): string =>
    time.includes('/') ? time : `${time}${doubt}`;

const ends = (time: string): readonly [string, string] => {
  const [from = '', to = from] = time.split('/');
  return [from, to];
};

/** The longest first, so that "до към" is not taken for "до". */
const HEDGES = [
  ...said(
    ['около', 'към', 'ок.', 'някъде около', 'circa', 'ca.', 'c.', 'about', 'around'],
    doubted('~'),
  ),
  ...said(['може би', 'вероятно', 'сигурно', 'perhaps', 'maybe', 'probably'], doubted('?')),
  ...said(['преди', 'до', 'before', 'until'], (time) => `../${ends(time)[0]}`),
  ...said(['след', 'от', 'after', 'since'], (time) => `${ends(time)[1]}/..`),
  ...said(
    ['през', 'във', 'в', 'по време на', 'по', 'in', 'during', 'in the', 'during the', 'the'],
    (time) => time,
  ),
].toSorted((one, other) => other.said.length - one.said.length);

function said(all: readonly string[], means: (time: string) => string) {
  return all.map((words) => ({ said: words, means }));
}

/** Every way to name a time that begins and ends with itself. */
function readTime(words: string): readonly string[] {
  const time = readYear(words) ?? readDay(words) ?? readDecade(words) ?? readCentury(words);
  return time === undefined ? (EVENTS.get(words) ?? []) : [time];
}

const readYear = (words: string): string | undefined => {
  const { season, year } =
    /^(?:(?<season>\p{L}+) (?:на |of )?)?(?<year>\d{4})$/u.exec(words)?.groups ?? {};
  // A season has no days that everybody agrees on. The words themselves are kept beside the date.
  return season === undefined || SEASONS.has(season) ? year : undefined;
};

const two = (number: string | number): string => String(number).padStart(2, '0');

function readDay(words: string): string | undefined {
  if (/^\d{4}-\d\d(?:-\d\d)?$/u.test(words)) return words;
  const { day, month, year } =
    (
      /^(?:(?<day>\d{1,2})[ ./-]+)?(?<month>\d{1,2}|\p{L}+)\.?[ ./-]+(?<year>\d{4})$/u.exec(
        words,
      ) ?? /^(?<month>\p{L}+) (?<day>\d{1,2}) (?<year>\d{4})$/u.exec(words)
    )?.groups ?? {};
  if (month === undefined || year === undefined) return undefined;
  const number = MONTHS.get(month) ?? Number(month);
  return day === undefined ? `${year}-${two(number)}` : `${year}-${two(number)}-${two(day)}`;
}

function readDecade(words: string): string | undefined {
  const { decade, name, century } =
    (
      /^(?<decade>(?:1[5-9]|20)?\d0)-?(?:те|s|'s)(?: години| г\.?)?(?: (?:на|през|от) (?<century>.+) век)?$/u.exec(
        words,
      ) ?? /^(?<name>\p{L}+)(?: години)?(?: (?:на|през|от) (?<century>.+) век)?$/u.exec(words)
    )?.groups ?? {};
  const tens = decade ?? DECADES.get(name ?? '');
  if (tens === undefined) return undefined;
  if (tens.length === 4) return `${tens.slice(0, 3)}X`;
  // Whoever says "the thirties" and nothing else means those that people alive have heard about.
  const hundreds = century === undefined ? 19 : centuryOf(century);
  return hundreds === undefined ? undefined : `${hundreds}${tens.slice(0, 1)}X`;
}

/** The first two digits of its years: 18 for the 19th. */
function centuryOf(words: string): number | undefined {
  const number =
    CENTURIES.get(words) ??
    Number(/^(?<number>\d{1,2})(?:-?(?:ти|ми|th|st)|\.)?$/u.exec(words)?.groups?.['number']);
  return number >= 6 && number <= 21 ? number - 1 : undefined;
}

function readCentury(words: string): string | undefined {
  const { part, name } =
    /^(?:(?<part>\p{L}+) (?:на |of )(?:the )?)?(?<name>\S+) (?:век|в\.|century)$/u.exec(words)
      ?.groups ?? {};
  const hundreds = centuryOf(name ?? '');
  if (hundreds === undefined) return undefined;
  if (part === undefined) return `${two(hundreds)}XX`;
  const years = PARTS_OF_CENTURY.get(part);
  return years && `${two(hundreds)}${years[0]}/${two(hundreds)}${years[1]}`;
}

/** From the beginning of the first to the end of the second, for all that they can mean. */
const joined = (from: readonly string[], to: readonly string[]): readonly string[] =>
  from.flatMap((one) =>
    to.flatMap((other) => {
      const [first, last] = [ends(one)[0], ends(other)[1]];
      return first === '..' || last === '..' ? [] : [`${first}/${last}`];
    }),
  );
