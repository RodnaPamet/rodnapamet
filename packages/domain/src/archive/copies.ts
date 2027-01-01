/** In points, or in anything else as long as both are the same. */
export interface Extent {
  readonly width: number;
  readonly height: number;
}

/** How long the longer side of a copy is, in points: for lists, for a page, and to read what is written on it. */
const PICTURE_COPIES = [
  { name: 'small', longest: 480 },
  { name: 'medium', longest: 1200 },
  { name: 'large', longest: 2600 },
] as const;

/** As large as this we draw what has no size in points of its own, for example a page of a book. */
export const LARGEST_COPY = PICTURE_COPIES[2].longest;

/** From the smallest to the largest. */
export const PICTURE_NAMES = ['small', 'medium', 'large'] as const;

export type PictureName = (typeof PICTURE_NAMES)[number];

export type PictureCopy = Extent & { readonly name: PictureName };

/** Under which names there is something of a file: as it was sent, and as the pages show it. */
export const KEPT_NAMES = ['original', 'sound', ...PICTURE_NAMES] as const;

export type KeptName = (typeof KEPT_NAMES)[number];

/**
 * What whoever reviews an item gets of its files: what everybody will get, never the original, and "whole", which is a
 * recording with the moments in it that nobody else hears.
 */
export const REVIEW_NAMES = ['whole', 'sound', ...PICTURE_NAMES] as const;

export type ReviewName = (typeof REVIEW_NAMES)[number];

/** More than any camera or scanner makes today, and less than what our programs could not hold. */
export const MOST_POINTS = 400_000_000;

/** What the longest recording may take. Whoever has more can cut it, and people find their way more easily. */
export const LONGEST_RECORDING = 12 * 60 * 60;

/** How many pages one PDF may have. A longer work comes in several, as its volumes do. */
export const MOST_PAGES = 2000;

/**
 * The copies that we make of a picture. None is larger than the picture, so a small one has fewer. The last one
 * then is as large as the picture itself, because the site never shows an original.
 */
export function copiesOf({ width, height }: Extent): readonly PictureCopy[] {
  const longer = Math.max(width, height);
  return PICTURE_COPIES.filter((_, place) => {
    const smaller = PICTURE_COPIES[place - 1];
    return !smaller || longer > smaller.longest;
  }).map(({ name, longest }) => {
    const share = Math.min(1, longest / longer);
    const scaled = (side: number) => Math.max(1, Math.round(side * share));
    return { name, width: scaled(width), height: scaled(height) };
  });
}
