import { saidIn, type SaidDate } from '@rodnapamet/domain';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';

/** How a page says when something is from. */
export type DateTexts = Readonly<
  Record<
    | 'year'
    | 'decade'
    | 'firstDecade'
    | 'century'
    | 'about'
    | 'perhaps'
    | 'before'
    | 'after'
    | 'between',
    string
  >
>;

/** "1935~" as people say it: "около 1935 г.". */
export function sayDate(edtf: string, texts: DateTexts, language: Locale): string {
  const said = saidIn(edtf);
  if ('only' in said) return sayOne(said.only, texts, language);
  const [from, to] = [said.from, said.to].map((end) => end && sayOne(end, texts, language));
  if (from !== undefined && to !== undefined) return filled(texts.between, { from, to });
  if (from !== undefined) return filled(texts.after, { date: from });
  return to === undefined ? '' : filled(texts.before, { date: to });
}

function sayOne(said: SaidDate, texts: DateTexts, language: Locale): string {
  const date = sayTime(said, texts, language);
  if (said.doubt === '~') return filled(texts.about, { date });
  return said.doubt ? filled(texts.perhaps, { date }) : date;
}

function sayTime(
  { precision, year, month, day }: SaidDate,
  texts: DateTexts,
  language: Locale,
): string {
  const century = ordinal(Math.floor(year / 100) + 1, language);
  if (precision === 'century') return filled(texts.century, { century });
  if (precision === 'decade') {
    // "The 1900s" may be the whole century.
    return filled(year % 100 === 0 ? texts.firstDecade : texts.decade, { century, year });
  }
  if (precision === 'year') return filled(texts.year, { year });
  const moment = new Date(Date.UTC(2000, month - 1, day));
  moment.setUTCFullYear(year);
  return new Intl.DateTimeFormat(language, {
    ...(precision === 'day' && { day: 'numeric' }),
    ...{ month: 'long', year: 'numeric', timeZone: 'UTC' },
  }).format(moment);
}

/** There is only one century of ours that English does not end with "th". */
const ordinal = (century: number, language: Locale): string => {
  if (language === 'bg') return `${String(century)}.`;
  return century === 21 ? '21st' : `${String(century)}th`;
};
