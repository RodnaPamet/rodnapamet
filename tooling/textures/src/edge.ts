import { weave, type Cloth } from './cloth.ts';
import type { Colour } from './colour.ts';
import { draw, type Image, type Pixel } from './image.ts';
import { hash } from './noise.ts';

export interface Edge {
  readonly cloth: Cloth;
  /** The side of the cloth where the teeth are. */
  readonly side: 'bottom' | 'top';
  readonly width: number;
  readonly height: number;
  /** Teeth in one repeat of the image. */
  readonly teeth: number;
  /** Length of a tooth in pixels. */
  readonly depth: number;
  /** The thread along the cut. */
  readonly trim: { readonly colour: Colour; readonly width: number; readonly strength: number };
  /** How far the shadow under the cloth reaches, or 0 for none. */
  readonly shadow: number;
}

/** Cloth cut in a zigzag, as with pinking shears, transparent beyond the cut. */
export function edge(options: Edge): Image {
  const { cloth, side, width, height, trim, shadow } = options;
  const colour = weave(cloth, width, height * 4);
  return draw(width, height, (x, y): Pixel => {
    // Measured from the cloth towards the points of the teeth.
    const out = side === 'bottom' ? y : height - 1 - y;
    const inside = cutAt(options, x) - out;
    const cover = clamp(inside * 0.7 + 0.5);
    const [red, green, blue] = colour(x, y);
    const trimmed = trim.strength * clamp(1 - Math.abs(inside - trim.width / 2) / trim.width);
    const blend = (from: number, to: number) => from + (to - from) * trimmed;
    const dark = shadow === 0 ? 0 : 0.62 * clamp(1 + (inside + 1) / shadow) ** 1.6;
    const opacity = cover + dark * (1 - cover);
    // Black shows through where the cloth does not cover its shadow.
    const over = (from: number, to: number) => (blend(from, to) * cover) / Math.max(opacity, 1e-6);
    return [
      over(red, trim.colour[0]),
      over(green, trim.colour[1]),
      over(blue, trim.colour[2]),
      255 * opacity,
    ];
  });
}

/** Where the cloth ends at this column, in pixels from its straight side. */
function cutAt({ width, height, teeth, depth, cloth, shadow }: Edge, x: number): number {
  const place = (x / width) * teeth;
  const tooth = Math.floor(place);
  const vary = (index: number, seed: number) => hash(index % teeth, seed, cloth.seed) - 0.5;
  // Scissors are held by hand: no two teeth are the same.
  const middle = 0.5 + 0.16 * vary(tooth, 1);
  const part = place - tooth;
  const rise = part < middle ? part / middle : (1 - part) / (1 - middle);
  const rounded = Math.sin((Math.PI / 2) * rise) * 0.35 + rise * 0.65;
  const longest = height - Math.max(1, shadow * 0.8);
  const base = longest - depth;
  const notch = depth * 0.16 * (part < middle ? vary(tooth, 2) : vary(tooth + 1, 2));
  return base + (depth + depth * 0.24 * vary(tooth, 3)) * rounded + notch * (1 - rise);
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
