'use client';

import {
  LONGEST_DATE,
  needsCalendar,
  periodOf,
  type Calendar,
  type ItemDate,
} from '@rodnapamet/domain';
import { Choices, TextField } from '@rodnapamet/ui';
import { use, useState } from 'react';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/routing.ts';
import { dateReader } from '../date-reader.ts';
import { sayDate, type DateTexts } from '../say-date.ts';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';

export type WhenTexts = Readonly<
  Record<'title' | 'dated' | 'datedHint' | 'understood' | 'not' | 'which', string>
> & {
  readonly calendar: Readonly<Record<'question' | Calendar, string>>;
  readonly wrong: Readonly<Record<'dated' | 'date', string>>;
};

const FIELDS = ['dated', 'date'];

/** Since the first of April 1916 there is only one calendar in Bulgaria. */
const ONE_CALENDAR = '1916-04-01';

const mayBeOld = (edtf: string): boolean =>
  needsCalendar(edtf) &&
  !((periodOf({ edtf, calendar: 'gregorian' }).earliest ?? '') >= ONE_CALENDAR);

/** The date that is meant by what stands in the fields. */
function dateIn(entries: FormData, read: (words: string) => readonly string[]): ItemDate | null {
  const options = read(textIn(entries, 'dated') ?? '');
  const chosen = textIn(entries, 'date');
  const edtf = options.length > 1 ? options.find((option) => option === chosen) : options[0];
  if (edtf === undefined) return null;
  if (!needsCalendar(edtf)) return { edtf, calendar: null };
  const calendar = (textIn(entries, 'calendar') as Calendar | null) ?? 'unknown';
  return { edtf, calendar: mayBeOld(edtf) ? calendar : 'gregorian' };
}

/** When it was, in the words of the family. The page says how it has understood them. */
export function When({
  texts,
  dates,
  language,
  ...question
}: Question & {
  readonly texts: WhenTexts;
  readonly dates: DateTexts;
  readonly language: Locale;
}) {
  const { readDate } = use(dateReader());
  const { dated, date } = question.draft;
  const [now, setNow] = useState({ words: dated ?? '', edtf: date?.edtf });
  const options = readDate(now.words);
  const edtf = options.length === 1 ? options[0] : options.find((option) => option === now.edtf);
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      onChange={(entries) => {
        setNow({
          words: textIn(entries, 'dated') ?? '',
          edtf: textIn(entries, 'date') ?? undefined,
        });
      }}
      read={(entries) => ({ dated: textIn(entries, 'dated'), date: dateIn(entries, readDate) })}
    >
      {(wrong) => (
        <>
          <TextField
            label={texts.dated}
            hint={texts.datedHint}
            name="dated"
            maxLength={LONGEST_DATE}
            autoComplete="off"
            defaultValue={dated ?? ''}
            error={wrong['dated'] ?? wrong['date']}
          />
          <p role="status">
            {now.words !== '' && options.length === 0 && texts.not}
            {options.length === 1 &&
              edtf !== undefined &&
              filled(texts.understood, { date: sayDate(edtf, dates, language) })}
          </p>
          {options.length > 1 && (
            <Choices
              key={options.join()}
              question={texts.which}
              name="date"
              options={options.map((value) => ({ value, text: sayDate(value, dates, language) }))}
              chosen={edtf === undefined ? [] : [edtf]}
            />
          )}
          {edtf !== undefined && mayBeOld(edtf) && (
            <Choices
              question={texts.calendar.question}
              name="calendar"
              options={(['julian', 'gregorian', 'unknown'] as const).map((value) => ({
                value,
                text: texts.calendar[value],
              }))}
              chosen={[date?.calendar ?? 'unknown']}
            />
          )}
        </>
      )}
    </Step>
  );
}
