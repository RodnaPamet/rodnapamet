import type { OpenedReview } from '@rodnapamet/contracts';
import type { Part } from '../contribute/recording/interview.ts';
import { filled } from '../forms/filled.ts';
import type { ReviewPaths, ReviewTexts } from './texts.ts';

export const nameOfPart = ({ part }: Pick<ReviewTexts['heard'], 'part'>, before: number) =>
  filled(part, { number: String(before + 1) });

/** The files of a recording for the player: whole, or as others hear them. */
export const soundsOf = (
  {
    id,
    review,
    paths,
    texts,
  }: {
    readonly id: string;
    readonly review: Pick<OpenedReview, 'files'>;
    readonly paths: Pick<ReviewPaths, 'view'>;
    readonly texts: Pick<ReviewTexts, 'heard'>;
  },
  name: 'whole' | 'sound',
): readonly Part[] =>
  review.files.map(({ id: file, seconds = 0, wave = [] }, part) => ({
    file,
    name: nameOfPart(texts.heard, part),
    src: filled(paths.view, { id, file, name }),
    seconds,
    wave,
  }));
