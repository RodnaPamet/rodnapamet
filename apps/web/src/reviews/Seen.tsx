'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { paragraphsOf } from '@rodnapamet/domain';
import { Frames, Reader } from '@rodnapamet/ui';
import { useState } from 'react';
import { filled } from '../forms/filled.ts';
import { Numbers } from './Numbers.tsx';
import type { ReviewPaths, ReviewTexts } from './texts.ts';
import { Written } from './Written.tsx';

interface Page {
  readonly file: string;
  /** Only in a file with pages, counted from 1. */
  readonly page?: number;
}

/** Each picture and each page of an item, as everybody will see them. */
export function Seen({
  id,
  review,
  paths,
  texts,
}: {
  readonly id: string;
  readonly review: OpenedReview;
  readonly paths: ReviewPaths;
  readonly texts: ReviewTexts;
}) {
  const [at, setAt] = useState<number>();
  /** How wide each is by its height. The server does not say it, so the first picture that comes does. */
  const [ratios, setRatios] = useState<Readonly<Record<string, number>>>({});

  const pages = review.files.flatMap(({ id: file, pages: count }): readonly Page[] => {
    if (count === undefined) return [{ file }];
    return Array.from({ length: count }, (_, place) => ({ file, page: place + 1 }));
  });

  const { seen } = texts;
  const isWritten = review.facts.kind === 'book' || review.facts.kind === 'document';
  const nameOf = (number: number) =>
    filled(isWritten ? seen.page : seen.picture, {
      at: String(number),
      count: String(pages.length),
    });
  const viewOf = ({ file, page }: Page, name: 'medium' | 'large') =>
    filled(paths.view, { id, file, name }) + (page === undefined ? '' : `?page=${String(page)}`);

  const ratioOf = (page: Page | undefined) => (page && ratios[viewOf(page, 'medium')]) ?? 1;
  const picture = (page: Page | undefined, isClose = false) =>
    page && (
      // eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already.
      <img
        key={viewOf(page, 'medium')}
        src={viewOf(page, isClose ? 'large' : 'medium')}
        alt=""
        loading="lazy"
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
          if (naturalHeight > 0) {
            setRatios((known) => ({
              ...known,
              [viewOf(page, 'medium')]: naturalWidth / naturalHeight,
            }));
          }
        }}
      />
    );

  // Of a file with many pages only the first stands here. Whoever opens it can turn to the others.
  const first = pages.flatMap((page, place) => ((page.page ?? 1) === 1 ? [{ page, place }] : []));
  return (
    <>
      <h2>{isWritten ? seen.pages : seen.pictures}</h2>
      <p>{seen.about}</p>
      <Numbers
        places={pages.flatMap(({ file, page = 1 }, place) =>
          review.numbers.some((number) => number.file === file && number.page === page)
            ? [
                {
                  name: nameOf(place + 1),
                  onShow: () => {
                    setAt(place + 1);
                  },
                },
              ]
            : [],
        )}
        texts={texts}
      />
      <Frames
        frames={first.map(({ page, place }) => ({
          label: filled(seen.open, { name: nameOf(place + 1) }),
          picture: picture(page),
          ratio: ratioOf(page),
        }))}
        onOpen={(number) => {
          setAt((first[number - 1]?.place ?? 0) + 1);
        }}
      />
      <Reader
        title={review.facts.title ?? texts.untitled}
        count={pages.length}
        at={at}
        onTurn={setAt}
        pageAt={(number) => ({ name: nameOf(number), ratio: ratioOf(pages[number - 1]) })}
        picture={(number, isClose) => picture(pages[number - 1], isClose)}
        words={seen}
        book={isWritten ? { ...seen, page: seen.number } : undefined}
        text={(number) => {
          const { file = '', page = 1 } = pages[number - 1] ?? {};
          const path = filled(paths.page, { id, file, page: String(page) });
          return <Written key={path} path={path} linesOf={paragraphsOf} texts={texts} />;
        }}
      />
    </>
  );
}
