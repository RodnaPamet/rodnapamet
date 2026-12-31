import type { Extent } from './copies.ts';
import type { ItemFacts, ItemKind } from './item.ts';
import { POSITIONS } from './mention.ts';

/**
 * A round place in a picture that nobody but its contributor shall see, such as the face of a child of today.
 * All three are whole thousandths: "x" of the width, "y" of the height, and the radius of the longer side.
 */
export interface HiddenPlace {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** On what people are seen. In a document they are named, and in a recording they are heard. */
export const PICTURED: readonly ItemKind[] = ['photo', 'album'];

/** Whether a living person can be recognised on a photograph, so that we need their consent or have to hide them. */
export const showsPeopleOfToday = ({
  kind,
  showsLiving,
}: Pick<ItemFacts, 'kind' | 'showsLiving'>): boolean =>
  showsLiving === true && PICTURED.includes(kind);

/** From a face in a school photograph to one that fills the whole picture. */
export const HIDDEN_RADIUS = { min: 5, max: POSITIONS / 2 } as const;

/** In one picture. A school photograph can have a hundred children. */
export const MOST_HIDDEN = 150;

/**
 * The same places as numbers in a row, as the database keeps them. They are in an order of their own, because it
 * does not matter which one was marked first, and one that was marked twice is there once.
 */
export function numbersOf(places: readonly HiddenPlace[]): readonly number[] {
  const rows = new Map(places.map(({ x, y, radius }) => [[x, y, radius].join(), [x, y, radius]]));
  return [...rows].toSorted(([one], [other]) => (one < other ? -1 : 1)).flatMap(([, row]) => row);
}

export function placesFrom(numbers: readonly number[]): readonly HiddenPlace[] {
  const places: HiddenPlace[] = [];
  for (let at = 0; at + 2 < numbers.length; at += 3) {
    const [x = 0, y = 0, radius = 0] = numbers.slice(at, at + 3);
    places.push({ x, y, radius });
  }
  return places;
}

/** A circle in points of a picture, and the part of the picture that it touches. */
export interface Disc {
  readonly centre: { readonly x: number; readonly y: number };
  readonly radius: number;
  readonly box: Extent & { readonly left: number; readonly top: number };
}

/**
 * Where a hidden place is in a copy of this size. It is always a little too large, never too small. What lies beyond
 * the edge of the picture is not in the box, which has at least one point.
 */
export function discIn({ width, height }: Extent, { x, y, radius }: HiddenPlace): Disc {
  const centre = { x: (x / POSITIONS) * width, y: (y / POSITIONS) * height };
  const reach = Math.ceil((radius / POSITIONS) * Math.max(width, height)) + 1;
  const [left, right] = between(centre.x, reach, width);
  const [top, bottom] = between(centre.y, reach, height);
  return { centre, radius: reach, box: { left, top, width: right - left, height: bottom - top } };
}

/** From the first point to the one after the last, both inside the picture. */
function between(centre: number, reach: number, side: number): readonly [number, number] {
  const first = Math.min(side - 1, Math.max(0, Math.floor(centre - reach)));
  return [first, Math.max(first + 1, Math.min(side, Math.ceil(centre + reach)))];
}
