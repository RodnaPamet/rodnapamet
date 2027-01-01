'use client';

import type { PageText as Read } from '@rodnapamet/contracts';
import { paragraphsOf } from '@rodnapamet/domain';
import { Alert, Loading, TextButton } from '@rodnapamet/ui';
import { useEffect, useState } from 'react';
import { ask } from '../forms/ask.ts';

export type PageTextTexts = Readonly<
  Record<
    | 'readBy'
    | 'checkedBy'
    | 'correct'
    | 'loading'
    | 'awaited'
    | 'unread'
    | 'empty'
    | 'failed'
    | 'again',
    string
  >
>;

/** What a program has read on a page, for whoever can not see it or would like it in larger letters. */
export function PageText({
  address,
  toCorrect,
  language,
  words,
}: {
  readonly address: string;
  /** Where somebody can correct it. */
  readonly toCorrect: string;
  /** In which language it is written, so that it is read aloud as it should. */
  readonly language: string | undefined;
  readonly words: PageTextTexts;
}) {
  const [found, setFound] = useState<Read | 'failed'>();
  const [time, setTime] = useState(1);

  useEffect(() => {
    let isGone = false;
    void ask('GET', address).then((answer) => {
      if (!isGone) setFound(answer.outcome === 'done' ? (answer.body as Read) : 'failed');
    });
    return () => {
      isGone = true;
    };
  }, [address, time]);

  if (!found) return <Loading label={words.loading} />;
  if (found === 'failed') {
    return (
      <>
        <Alert>{words.failed}</Alert>
        <TextButton
          onClick={() => {
            setFound(undefined);
            setTime(time + 1);
          }}
        >
          {words.again}
        </TextButton>
      </>
    );
  }
  const { text, isAwaited, isChecked } = found;
  if (text === null) return <p>{isAwaited ? words.awaited : words.unread}</p>;
  return (
    <>
      {text === '' && !isChecked ? (
        <p>{words.empty}</p>
      ) : (
        <p>{isChecked ? words.checkedBy : words.readBy}</p>
      )}
      <p>
        <a href={toCorrect}>{words.correct}</a>
      </p>
      <div lang={language}>
        {paragraphsOf(text).map((paragraph, place) => (
          <p key={place}>{paragraph}</p>
        ))}
      </div>
    </>
  );
}
