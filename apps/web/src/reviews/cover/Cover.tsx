'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { Fold } from '@rodnapamet/ui';
import { type ReactNode, useState } from 'react';
import { pagesOf } from '../pages.ts';
import type { About } from './CoverForm.tsx';
import { CoverPictures } from './CoverPictures.tsx';
import { CoverSound } from './CoverSound.tsx';
import { COVER } from './words.ts';

/**
 * Covers a face or mutes a moment for a contributor who does not do it. A place belongs to a whole file, so the pages
 * of a PDF cannot be covered here.
 */
export function Cover({ review, ...about }: About & { readonly review: OpenedReview }) {
  const words = COVER[about.language];
  if (review.facts.kind === 'audio') {
    return (
      <Later title={words.heard.title}>{() => <CoverSound {...about} review={review} />}</Later>
    );
  }
  const { pages, nameOf } = pagesOf(review, about.texts.seen);
  const [first, ...others] = pages.flatMap(({ file, page }, place) =>
    page === undefined ? [{ file, name: nameOf(place + 1) }] : [],
  );
  if (!first) return null;
  return (
    <Later title={words.seen.title}>
      {() => <CoverPictures {...about} pictures={[first, ...others]} />}
    </Later>
  );
}

/** Few reviews need it, so its picture or its recording comes once somebody opens it. */
function Later({
  title,
  children,
}: {
  readonly title: string;
  readonly children: () => ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Fold
      title={title}
      onOpen={() => {
        setOpen(true);
      }}
    >
      {isOpen && children()}
    </Fold>
  );
}
