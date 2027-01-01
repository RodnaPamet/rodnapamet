'use client';

import type { Extent } from '@rodnapamet/domain';
import { Notice, Reader, type ReaderWords } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { filled } from '../forms/filled.ts';
import { FIND } from './find.ts';
import { PageText, type PageTextTexts } from './PageText.tsx';
import { type ShareTexts, useShare } from './use-share.ts';

export type ReadingTexts = PageTextTexts &
  ReaderWords &
  Readonly<Record<'number' | 'of' | 'two' | 'text' | 'find', string>>;

/** The pictures of an item on the whole screen, or a book with the text of its pages. */
export function Reading({
  title,
  count,
  at,
  onTurn,
  isBook,
  language,
  under,
  toCorrect,
  nameOf,
  sizeOf,
  picture,
  words,
  share: shareWords,
}: {
  readonly title: string;
  readonly count: number;
  readonly at: number;
  readonly onTurn: (page: number | undefined) => void;
  readonly isBook: boolean;
  readonly language: string | undefined;
  /** The address below which our server has the pages. */
  readonly under: string;
  /** The address below which the texts of the pages are corrected. */
  readonly toCorrect: string;
  readonly nameOf: (page: number) => string;
  readonly sizeOf: (page: number) => Extent;
  readonly picture: (page: number, sizes: string, name: string) => ReactNode;
  readonly words: ReadingTexts;
  readonly share: ShareTexts;
}) {
  const { said, share } = useShare(shareWords);
  const ratioOf = (page: number) => {
    const { width, height } = sizeOf(page);
    return width / height;
  };

  return (
    <Reader
      {...{ title, count, at, onTurn, words }}
      pageAt={(page) => ({ name: nameOf(page), ratio: ratioOf(page) })}
      picture={(page, isClose) => {
        const sizes = `min(100vw, ${(100 * ratioOf(page)).toFixed(1)}vh)`;
        return picture(page, isClose ? '2600px' : sizes, nameOf(page));
      }}
      {...(isBook && {
        book: {
          ...{ page: words.number, of: filled(words.of, { count }) },
          ...{ two: words.two, text: words.text },
        },
        text: (page: number) => (
          <PageText
            key={page}
            address={`${under}/${String(page)}/text`}
            toCorrect={`${toCorrect}/${String(page)}`}
            language={language}
            words={words}
          />
        ),
      })}
    >
      <button
        type="button"
        onClick={() => {
          void share(title, `${location.origin}${location.pathname}#p${String(at)}`);
        }}
      >
        {shareWords.action}
      </button>
      {/* It lies on the page, so this closes the reader as well. */}
      {isBook && count > 1 && <a href={`#${FIND}`}>{words.find}</a>}
      {/* The one of the page would lie under the reader. */}
      <Notice>{said}</Notice>
    </Reader>
  );
}
