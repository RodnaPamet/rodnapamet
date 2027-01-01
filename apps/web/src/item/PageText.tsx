'use client';

import { paragraphsOf } from '@rodnapamet/domain';
import { NotHere, type NotHereTexts } from './NotHere.tsx';
import { usePageText } from './use-page-text.ts';

export type PageTextTexts = NotHereTexts &
  Readonly<Record<'readBy' | 'checkedBy' | 'correct' | 'awaited' | 'unread' | 'empty', string>>;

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
  const { found, again } = usePageText(address);
  if (!found || found === 'failed') {
    return <NotHere hasFailed={found === 'failed'} {...{ again, words }} />;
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
