/** A repeatable number from 0 to 1 for a point of a grid. The same input always gives the same. */
export function hash(x: number, y: number, seed: number): number {
  let mixed =
    Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 2 ** 32;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (value: number, size: number) => ((value % size) + size) % size;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/**
 * Soft noise from 0 to 1. It repeats after "columns" and "rows" steps, so an image made from it can
 * be laid side by side without a seam.
 */
export function noise(x: number, y: number, columns: number, rows: number, seed: number): number {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const at = (dx: number, dy: number) => hash(wrap(left + dx, columns), wrap(top + dy, rows), seed);
  const across = smooth(x - left);
  return mix(mix(at(0, 0), at(1, 0), across), mix(at(0, 1), at(1, 1), across), smooth(y - top));
}

/** Several layers of noise, each finer and fainter than the one before. "x" and "y" run from 0 to 1. */
export function clouds(x: number, y: number, steps: number, layers: number, seed: number): number {
  let [sum, weight, share] = [0, 0, 1];
  for (let layer = 0; layer < layers; layer += 1) {
    const size = steps * 2 ** layer;
    sum += share * noise(x * size, y * size, size, size, seed + layer);
    weight += share;
    share /= 2;
  }
  return sum / weight;
}
