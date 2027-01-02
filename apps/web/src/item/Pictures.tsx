'use client';

import { copiesOf, type Extent, type PictureName } from '@rodnapamet/domain';
import { Frames, Notice } from '@rodnapamet/ui';
import { useEffect } from 'react';
import { filled } from '../forms/filled.ts';
import type { ReadingTexts } from './Reading.tsx';
import { usePage } from './use-page.ts';
import { useReader } from './use-reader.ts';
import type { ShareTexts } from './use-share.ts';

export type ReaderTexts = ReadingTexts &
  Readonly<Record<'open' | 'opening' | 'failedToOpen' | 'picture' | 'page', string>>;

/** A photograph, or a file with many pages. */
export type Pages = Extent & {
  /** The number of its first page within the whole item. */
  readonly first: number;
  readonly pages: number;
};

/** What there is to see of an item: each photograph in its frame, or the cover of a book, and all of it in the reader. */
export function Pictures({
  address,
  title,
  isBook,
  language,
  pictures,
  toCorrect,
  words,
  share: shareWords,
}: {
  /** The address of the item at our server, below which it has the pages. */
  readonly address: string;
  readonly title: string;
  /** Whether it is read. Then only the cover stands on the page. */
  readonly isBook: boolean;
  readonly language: string | undefined;
  /** In their order, and at least one. */
  readonly pictures: readonly Pages[];
  /** The address below which the texts of the pages are corrected. Nothing if they are not shown here. */
  readonly toCorrect?: string;
  readonly words: ReaderTexts;
  /** Nothing if the address of a page leads nobody else to it. */
  readonly share?: ShareTexts;
}) {
  const under = `${address}/pages`;
  const count = pictures.reduce((sum, { pages }) => sum + pages, 0);
  const [at, turnTo] = usePage(count);
  const [Reader, news] = useReader(at !== undefined, () => {
    turnTo(undefined);
  });

  const viewOf = (page: number, name: PictureName) => `${under}/${String(page)}/views/${name}`;
  const sizeOf = (page: number) =>
    pictures.findLast(({ first }) => first <= page) ?? { width: 1, height: 1 };
  const nameOf = (page: number) =>
    count === 1 ? title : filled(isBook ? words.page : words.picture, { at: page, count });
  const picture = (page: number, sizes: string, name: string, isFirst = true) => (
    // eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already.
    <img
      src={viewOf(page, 'medium')}
      srcSet={copiesOf(sizeOf(page))
        .map((copy) => `${viewOf(page, copy.name)} ${String(copy.width)}w`)
        .join(', ')}
      sizes={sizes}
      alt={name}
      loading={isFirst ? 'eager' : 'lazy'}
    />
  );

  // Whoever turns a page should not have to wait for the next one.
  const next = at !== undefined && at < count ? viewOf(at + 1, 'medium') : undefined;
  useEffect(() => {
    if (next !== undefined) new Image().src = next;
  }, [next]);

  return (
    <>
      <Frames
        frames={(isBook ? pictures.slice(0, 1) : pictures).map(
          ({ first, width, height }, place) => ({
            label: filled(words.open, { name: isBook ? title : nameOf(first) }),
            picture: picture(
              first,
              place === 0 ? '(width < 1024px) 100vw, 1000px' : '120px',
              '',
              place === 0,
            ),
            ratio: width / height,
          }),
        )}
        onOpen={(place) => {
          turnTo(pictures[place - 1]?.first);
        }}
      />
      {Reader && at !== undefined && (
        <Reader
          {...{ title, count, at, isBook, language, words, nameOf, sizeOf, picture }}
          {...{ under, toCorrect, share: shareWords, onTurn: turnTo }}
        />
      )}
      <Notice>{news && words[news]}</Notice>
    </>
  );
}
