'use client';

import type { ReviewedPage } from '@rodnapamet/contracts';
import { Alert, Loading, TextButton } from '@rodnapamet/ui';
import { useOwn } from '../accounts/own.tsx';
import type { ReviewTexts } from './texts.ts';

/** What is written on a page, or said in ten minutes of a recording. */
export function Written({
  path,
  linesOf,
  texts: { text: words },
}: {
  readonly path: string;
  /** Where a new line begins is known differently of a page and of a recording. */
  readonly linesOf: (text: string) => readonly string[];
  readonly texts: Pick<ReviewTexts, 'text'>;
}) {
  const { own, refresh } = useOwn<ReviewedPage>(path);
  if (own === 'loading') return <Loading label={words.loading} />;
  if (typeof own === 'string') {
    return (
      <>
        <Alert tone="error">{words.failed}</Alert>
        <TextButton onClick={refresh}>{words.again}</TextButton>
      </>
    );
  }
  if (own.text === null || own.text === '') return <p>{words.none}</p>;
  return (
    <>
      <p>{own.isChecked ? words.checked : words.program}</p>
      {linesOf(own.text).map((line, place) => (
        <p key={place}>{line}</p>
      ))}
    </>
  );
}
