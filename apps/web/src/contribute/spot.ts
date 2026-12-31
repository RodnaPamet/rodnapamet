import type { Position } from '@rodnapamet/domain';

/** Thousandths of the width and of the height, from the upper left corner. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Where in a picture somebody is. A moment in a recording is no place in a picture. */
export const spotOf = ({
  position,
}: {
  readonly position?: Position | null | undefined;
}): Spot | null => (position && 'x' in position ? position : null);
