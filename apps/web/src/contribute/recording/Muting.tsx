'use client';

import { Alert } from '@rodnapamet/ui';
import { type Question, Step, type Told } from '../questions/Step.tsx';
import { type Heard, type Muted, type Part, withMoment, type WholeInterview } from './interview.ts';
import { addSilence, type SilenceTexts, useSilence } from './silence.ts';
import { Begins, Silences } from './Silences.tsx';

export type MutingTexts = SilenceTexts &
  Readonly<Record<'title' | 'about' | 'waiting' | 'wrong', string>>;

const FIELDS = ['muted'];

/** Where somebody is talked about who has not agreed to it. Nobody hears these moments but the contributor and us. */
export function Muting({
  texts,
  parts,
  now,
  onListen,
  onMuted,
  ...question
}: Question<WholeInterview> & {
  readonly texts: MutingTexts;
  readonly parts: readonly Part[];
  /** Where the player is. Nothing while there is nothing to play. */
  readonly now: Heard | undefined;
  readonly onListen: (place: Heard) => void;
  readonly onMuted: (muted: readonly Muted[]) => void;
}) {
  const { muted } = question.draft;
  const silence = useSilence(now, muted);
  const { next } = silence;
  const read = (_entries: FormData, isMore: boolean): Told<WholeInterview> => ({
    muted: isMore && next ? withMoment(muted, next) : muted,
  });

  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={{ muted: texts.wrong }}
      question={question}
      {...(next && { more: addSilence(texts, parts, next) })}
      onKept={silence.onForget}
      read={read}
      below={<Silences {...{ muted, parts, texts, onListen, onMuted }} />}
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          {!now && <p>{texts.waiting}</p>}
          <Begins {...{ silence, now, parts, texts }} />
          {wrong['muted'] && <Alert tone="error">{wrong['muted']}</Alert>}
        </>
      )}
    </Step>
  );
}
