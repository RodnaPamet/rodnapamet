import type { OpenedReview } from '@rodnapamet/contracts';
import { filled } from '../forms/filled.ts';
import type { ReviewTexts } from './texts.ts';

export interface Page {
  readonly file: string;
  /** Only in a file with pages, counted from 1. */
  readonly page?: number;
}

/** Each picture and each page of an item, one after another, and what each is called. */
export function pagesOf(
  { files, facts: { kind } }: Pick<OpenedReview, 'files' | 'facts'>,
  words: Pick<ReviewTexts['seen'], 'page' | 'picture'>,
) {
  const pages = files.flatMap(({ id: file, pages: count }): readonly Page[] => {
    if (count === undefined) return [{ file }];
    return Array.from({ length: count }, (_, place) => ({ file, page: place + 1 }));
  });
  const isWritten = kind === 'book' || kind === 'document';
  const nameOf = (number: number) =>
    filled(isWritten ? words.page : words.picture, {
      at: String(number),
      count: String(pages.length),
    });
  return { pages, isWritten, nameOf };
}
