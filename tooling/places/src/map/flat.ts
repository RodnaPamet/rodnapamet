import type { Point } from '../borders.ts';

/**
 * Where a point lies on the flat map of the whole world that every map on the web uses (EPSG:3857).
 * Its width and its height are 1, and its corner is in the north-west.
 */
export function onMap({ latitude, longitude }: Point): [x: number, y: number] {
  const north = Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));
  return [longitude / 360 + 0.5, 0.5 - north / (2 * Math.PI)];
}

/** One point of a line, whose numbers stand one after the other: x, y, x, y. */
export const pointAt = (line: Float64Array, n: number): [x: number, y: number] => [
  Number(line[2 * n]),
  Number(line[2 * n + 1]),
];
