import { fromGeojsonVt } from '@maplibre/vt-pbf';
import { onFlatMap } from '@rodnapamet/domain';
import { cut } from './cut.ts';
import { type Ground, layersOf } from './ground.ts';
import type { Frame } from './nature.ts';

export interface Tile {
  readonly zoom: number;
  readonly column: number;
  readonly row: number;
  readonly bytes: Uint8Array;
}

/** So many points wide a tile is drawn at its own zoom. */
const WIDTH = 512;
const EXTENT = 4096;

/**
 * How far a line may be from where it belongs, in points. The tiles of the last zoom are enlarged when
 * somebody goes closer, so theirs are finer.
 */
const FINENESS = { usual: 0.5, last: 0.2 };

/** All tiles in the frame from the first zoom to the last, also those with nothing but sea. */
export function tilesOf(
  ground: Ground,
  frame: Frame,
  { first, last }: { readonly first: number; readonly last: number },
): Tile[] {
  return numbers(first, last).flatMap((zoom) => {
    const fineness = zoom === last ? FINENESS.last : FINENESS.usual;
    const layers = Object.entries(layersOf(ground, fineness / (WIDTH * 2 ** zoom))).map(
      ([name, drawn]) => [name, cut(drawn, { zoom, extent: EXTENT })] as const,
    );
    return squaresIn(frame, zoom).map(([column, row]) => {
      const found = layers.flatMap(([name, squares]) => {
        const square = squares.getTile(zoom, column, row);
        return square && square.features.length > 0 ? [[name, square] as const] : [];
      });
      const bytes = fromGeojsonVt(Object.fromEntries(found), { version: 2, extent: EXTENT });
      return { zoom, column, row, bytes };
    });
  });
}

const numbers = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, n) => first + n);

/** The columns and rows of all tiles that touch the frame. */
function squaresIn([west, south, east, north]: Frame, zoom: number): [number, number][] {
  const [left, top, right, bottom] = [
    ...onFlatMap({ latitude: north, longitude: west }),
    ...onFlatMap({ latitude: south, longitude: east }),
  ].map((part) => Math.floor(part * 2 ** zoom)) as [number, number, number, number];
  return numbers(left, right).flatMap((column) =>
    numbers(top, bottom).map((row): [number, number] => [column, row]),
  );
}
