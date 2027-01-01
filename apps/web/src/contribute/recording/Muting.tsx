'use client';

import type { InterviewBody } from '@rodnapamet/contracts';
import { clockOf, MOST_MUTED } from '@rodnapamet/domain';
import { Alert, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import { type Question, Step, type Told } from '../questions/Step.tsx';
import {
  type Heard,
  type Muted,
  type Part,
  placeIn,
  withMoment,
  withoutMoment,
} from './interview.ts';

type Words =
  | ('title' | 'about' | 'waiting' | 'full' | 'begins' | 'from' | 'goOn' | 'add' | 'list' | 'none')
  | ('listen' | 'remove' | 'wrong');

export type MutingTexts = Readonly<Record<Words, string>>;

const FIELDS = ['muted'];

/** Where somebody is talked about who has not agreed to it. Nobody hears these moments but the contributor and us. */
export function Muting({
  texts,
  parts,
  now,
  onListen,
  onMuted,
  ...question
}: Question<InterviewBody> & {
  readonly texts: MutingTexts;
  readonly parts: readonly Part[];
  /** Where the player is. Nothing while there is nothing to play. */
  readonly now: Heard | undefined;
  readonly onListen: (place: Heard) => void;
  readonly onMuted: (muted: readonly Muted[]) => void;
}) {
  const { muted } = question.draft;
  const [from, setFrom] = useState<Heard>();

  const all = parts.flatMap(({ file }) =>
    (muted.find((one) => one.file === file)?.moments ?? []).map((moment) => ({ file, moment })),
  );
  const isFull = muted.some(
    ({ file, moments }) => file === now?.file && moments.length >= MOST_MUTED,
  );
  /** The second in which it ends is silent as well. */
  const next =
    from && from.file === now?.file && from.second <= now.second && !isFull
      ? { file: from.file, moment: { from: from.second, to: now.second + 1 } }
      : undefined;
  const read = (_entries: FormData, isMore: boolean): Told<InterviewBody> => ({
    muted: isMore && next ? withMoment(muted, next) : muted,
  });

  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={{ muted: texts.wrong }}
      question={question}
      {...(next && {
        more: filled(texts.add, {
          from: placeIn(parts, { file: next.file, second: next.moment.from }),
          to: clockOf(next.moment.to),
        }),
      })}
      onKept={() => {
        setFrom(undefined);
      }}
      read={read}
      below={
        all.length === 0 ? (
          <p>{texts.none}</p>
        ) : (
          <ol className={css['devices']} aria-label={texts.list}>
            {all.map(({ file, moment }) => {
              const place = { file, second: moment.from };
              const begins = placeIn(parts, place);
              return (
                <li key={begins}>
                  <b>{`${begins} – ${clockOf(moment.to)}`}</b>
                  <TextButton
                    onClick={() => {
                      onListen(place);
                    }}
                  >
                    {filled(texts.listen, { from: begins })}
                  </TextButton>
                  <TextButton
                    onClick={() => {
                      onMuted(withoutMoment(muted, { file, moment }));
                    }}
                  >
                    {filled(texts.remove, { from: begins })}
                  </TextButton>
                </li>
              );
            })}
          </ol>
        )
      }
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          {!now && <p>{texts.waiting}</p>}
          {isFull && <p>{texts.full}</p>}
          {now && !isFull && (
            <TextButton
              onClick={() => {
                setFrom(now);
              }}
            >
              {filled(texts.begins, { place: placeIn(parts, now) })}
            </TextButton>
          )}
          {from && (
            <p>
              {filled(texts.from, { place: placeIn(parts, from) })}
              {!next && ` ${texts.goOn}`}
            </p>
          )}
          {wrong['muted'] && <Alert tone="error">{wrong['muted']}</Alert>}
        </>
      )}
    </Step>
  );
}
