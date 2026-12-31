'use client';

import { TextButton } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';

export type LeafTexts = Readonly<Record<'which' | 'previous' | 'next', string>>;

/** Which one of several pictures is seen, and the way to the others. */
export function Leaf({
  seen,
  count,
  texts,
  onSee,
}: {
  readonly seen: number;
  readonly count: number;
  readonly texts: LeafTexts;
  readonly onSee: (picture: number) => void;
}) {
  if (count < 2) return null;
  const to = (picture: number) => () => {
    onSee((picture + count) % count);
  };
  return (
    <>
      <p role="status">{filled(texts.which, { number: seen + 1, count })}</p>
      <p>
        <TextButton onClick={to(seen - 1)}>{texts.previous}</TextButton>
        {' · '}
        <TextButton onClick={to(seen + 1)}>{texts.next}</TextButton>
      </p>
    </>
  );
}
