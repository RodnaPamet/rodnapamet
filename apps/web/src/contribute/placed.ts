import { POSITIONS } from '@rodnapamet/domain';
import type { Placed } from './questions/Placing.tsx';
import type { Spot } from './spot.ts';

/** The words for moving something in a picture. */
export type PlacingTexts = Readonly<Record<'across' | 'down' | 'ready', string>>;

export const middle: Spot = { x: POSITIONS / 2, y: POSITIONS / 2 };

/** Moves something in the picture, for whoever cannot touch it. */
export const waysOf = (
  { x, y }: Spot,
  texts: Pick<PlacingTexts, 'across' | 'down'>,
  onSpot: (spot: Spot) => void,
): Placed['sliders'] => [
  {
    ...{ label: texts.across, value: x },
    onMove: (to) => {
      onSpot({ x: to, y });
    },
  },
  {
    ...{ label: texts.down, value: y },
    onMove: (to) => {
      onSpot({ x, y: to });
    },
  },
];
