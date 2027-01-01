'use client';

import type { InterviewBody } from '@rodnapamet/contracts';
import { CHAPTER_TITLE, MOST_CHAPTERS } from '@rodnapamet/domain';
import { Alert, SelectField, TextButton, TextField } from '@rodnapamet/ui';
import { Fragment, useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import { Step, type Question, type Told } from '../questions/Step.tsx';
import { textIn } from '../questions/text-in.ts';
import {
  type Chapter,
  type Heard,
  inTheirOrder,
  nextQuestion,
  type Part,
  placeIn,
  titleOf,
} from './interview.ts';

type Words =
  | ('title' | 'about' | 'list' | 'none' | 'waiting' | 'full' | 'question' | 'other')
  | ('name' | 'nameHint' | 'add' | 'listen' | 'remove');

export type ChaptersTexts = Readonly<Record<Words, string>> & {
  readonly wrong: Readonly<Record<'title' | 'second', string>>;
};

const FIELDS = ['title', 'second'];

/** Where each question or story begins, so that nobody has to look for it in an hour of talk. */
export function Chapters({
  texts,
  questions,
  parts,
  now,
  onListen,
  onChapters,
  ...question
}: Question<InterviewBody> & {
  readonly texts: ChaptersTexts;
  /** The words of the questions, the first one first. */
  readonly questions: readonly string[];
  readonly parts: readonly Part[];
  /** Where the player is. Nothing while there is nothing to play. */
  readonly now: Heard | undefined;
  readonly onListen: (place: Heard) => void;
  readonly onChapters: (chapters: readonly Chapter[]) => void;
}) {
  const { chapters, form } = question.draft;
  /** Empty fields after each chapter. */
  const [added, setAdded] = useState(0);
  /** The number of the question that begins here, or nothing for a title of one's own. */
  const [said, setSaid] = useState<string | null>(null);
  const next = nextQuestion(chapters);
  const number = form === 'values' ? (said ?? (next === null ? '' : String(next))) : '';
  const isFull = chapters.length >= MOST_CHAPTERS;
  const canAdd = now !== undefined && !isFull;

  const nameOf = (chapter: Chapter) => titleOf(chapter, questions);

  function read(entries: FormData, isMore: boolean): Told<InterviewBody> {
    const title = textIn(entries, 'title');
    const asked = isMore && number !== '' ? Number(number) : null;
    if (!now || (title === null && !isMore)) return { chapters };
    if (title === null && asked === null) return { wrong: ['title'] };
    return { chapters: [...chapters, { ...now, question: title === null ? asked : null, title }] };
  }

  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      {...(canAdd && { more: filled(texts.add, { place: placeIn(parts, now) }) })}
      onKept={() => {
        setAdded((count) => count + 1);
        setSaid(null);
      }}
      read={read}
      below={
        chapters.length === 0 ? (
          <p>{texts.none}</p>
        ) : (
          <ol className={css['devices']} aria-label={texts.list}>
            {inTheirOrder(chapters, parts).map((chapter) => (
              <li key={`${chapter.file} ${String(chapter.second)}`}>
                <div>
                  <b>{nameOf(chapter)}</b>
                  <small>{placeIn(parts, chapter)}</small>
                </div>
                <TextButton
                  onClick={() => {
                    onListen(chapter);
                  }}
                >
                  {filled(texts.listen, { name: nameOf(chapter) })}
                </TextButton>
                <TextButton
                  onClick={() => {
                    onChapters(chapters.filter((one) => one !== chapter));
                  }}
                >
                  {filled(texts.remove, { name: nameOf(chapter) })}
                </TextButton>
              </li>
            ))}
          </ol>
        )
      }
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          {!now && <p>{texts.waiting}</p>}
          {isFull && <p>{texts.full}</p>}
          {canAdd && (
            <Fragment key={added}>
              {form === 'values' && (
                <SelectField
                  label={texts.question}
                  name="question"
                  value={number}
                  onChange={(event) => {
                    setSaid(event.currentTarget.value);
                  }}
                >
                  {questions.map((text, place) => (
                    <option key={text} value={place + 1}>
                      {`${String(place + 1)}. ${text}`}
                    </option>
                  ))}
                  <option value="">{texts.other}</option>
                </SelectField>
              )}
              {number === '' && (
                <TextField
                  label={texts.name}
                  hint={texts.nameHint}
                  name="title"
                  maxLength={CHAPTER_TITLE}
                  autoComplete="off"
                  error={wrong['title']}
                />
              )}
              {wrong['second'] && <Alert tone="error">{wrong['second']}</Alert>}
            </Fragment>
          )}
        </>
      )}
    </Step>
  );
}
