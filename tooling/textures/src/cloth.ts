import { colourAt, ranks, type Colour, type Ramp } from './colour.ts';
import { draw, type Image } from './image.ts';
import { hash, noise } from './noise.ts';

export interface Cloth {
  readonly seed: number;
  readonly ramp: Ramp;
  /** Width and height of one thread in pixels, before rounding to an even number of threads. */
  readonly thread: { readonly width: number; readonly height: number };
}

/** The red of the header and of the main headings. */
export const RED: Cloth = {
  seed: 11,
  thread: { width: 5.6, height: 4.63 },
  ramp: [
    [0, [118, 0, 0]],
    [0.15, [170, 6, 2]],
    [0.5, [209, 27, 11]],
    [0.85, [245, 71, 36]],
    [1, [255, 146, 76]],
  ],
};

/** The green of the smaller headings. */
export const GREEN: Cloth = {
  seed: 23,
  thread: { width: 6.1, height: 4.95 },
  ramp: [
    [0, [9, 58, 13]],
    [0.15, [16, 80, 21]],
    [0.5, [22, 95, 31]],
    [0.85, [33, 111, 48]],
    [1, [50, 124, 74]],
  ],
};

/** Woven cloth that repeats in both directions. */
export function weave(
  cloth: Cloth,
  width: number,
  height: number,
): (x: number, y: number) => Colour {
  const { seed, thread, ramp } = cloth;
  const columns = evenCount(width / thread.width);
  const rows = evenCount(height / thread.height);
  const light = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // Threads are not quite straight.
      const sway = 0.5 * (noise((x / width) * 24, (y / height) * 6, 24, 6, seed) - 0.5);
      const across = (x / width) * columns + sway;
      const down = (y / height) * rows + sway;
      light[y * width + x] = threadLight(across, down, columns, rows, seed);
    }
  }
  const share = ranks(light);
  return (x, y) => colourAt(ramp, share[(y % height) * width + (x % width)] ?? 0);
}

/** How bright the cloth is at this point, counted in threads from the left and from the top. */
function threadLight(across: number, down: number, columns: number, rows: number, seed: number) {
  const column = Math.floor(across);
  const row = Math.floor(down);
  const bulgeAcross = Math.sin(Math.PI * (across - column));
  const bulgeDown = Math.sin(Math.PI * (down - row));
  const cell = hash(wrap(column, columns), wrap(row, rows), seed + 3);
  // Upright threads are thicker, so the cloth looks ribbed. Each has its own shade.
  const rib = column % 2 === 0;
  const pair = wrap(Math.floor(column / 2), columns / 2);
  const shade = 0.6 * hash(pair, rib ? 1 : 2, seed + 1) + 0.4 * hash(0, wrap(row, rows), seed + 2);
  const dye = noise((across / columns) * 6, 0, 6, 1, seed + 4);
  const over = (column + row) % 2 === 0;
  const round = over
    ? bulgeAcross * (0.75 + 0.25 * bulgeDown)
    : bulgeDown * (0.5 + 0.5 * bulgeAcross);
  return round * (0.65 + 0.4 * cell) + 0.24 * shade + 0.2 * dye + (rib ? 0.14 : 0);
}

export function clothTile(cloth: Cloth, width: number, height: number): Image {
  const colour = weave(cloth, width, height);
  return draw(width, height, (x, y) => [...colour(x, y), 255]);
}

const evenCount = (threads: number) => Math.max(2, Math.round(threads / 2) * 2);
const wrap = (value: number, size: number) => ((value % size) + size) % size;
