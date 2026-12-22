import { colourAt, type Ramp } from './colour.ts';
import { draw, type Image } from './image.ts';
import { clouds, hash } from './noise.ts';

/** From the worn, bright middle to the burnt corners. */
const PAPER: Ramp = [
  [0, [237, 217, 160]],
  [0.25, [227, 197, 128]],
  [0.5, [214, 168, 86]],
  [0.72, [192, 134, 57]],
  [1, [98, 54, 21]],
];

/** The colour of the whole sheet: soft, so it stays small and is stretched to the screen. */
export function sheet(width: number, height: number): Image {
  return draw(width, height, (x, y) => {
    const [across, down] = [x / width, y / height];
    const side = Math.min(across, 1 - across);
    const end = Math.min(down, 1 - down);
    // Hands wear a page at its edges, but not evenly.
    const uneven = 0.6 + 0.8 * clouds(across, down, 5, 3, 17);
    const worn = uneven * (0.6 * Math.exp(-side / 0.11) + 0.55 * Math.exp(-end / 0.06));
    const stains = clouds(across, down, 5, 7, 5) - 0.5;
    const blotches = clouds(across, down, 22, 4, 41) - 0.5;
    // Where two folds of noise meet, a thin line appears, like a crease.
    const crease = Math.max(0, 1 - Math.abs(clouds(across, down, 3, 5, 97) - 0.5) * 60);
    const share = Math.min(
      1,
      Math.max(0, 0.18 + worn + stains * 0.66 + blotches * 0.34 + crease * 0.05),
    );
    return [...colourAt(PAPER, share), 255];
  });
}

/**
 * The rough surface: a tile of light and dark grains that lies over the sheet. Each point is the sum
 * of random points around it, so the grains are round and show no rows or columns.
 */
export function grain(size: number): Image {
  const wrap = (at: number) => (at + size) % size;
  const around = (x: number, y: number, reach: number, seed: number) => {
    let [sum, power] = [0, 0];
    const edge = Math.ceil(reach * 2);
    for (let down = -edge; down <= edge; down += 1) {
      for (let across = -edge; across <= edge; across += 1) {
        const weight = Math.exp(-(across ** 2 + down ** 2) / reach ** 2);
        sum += weight * (hash(wrap(x + across), wrap(y + down), seed) - 0.5);
        power += weight ** 2;
      }
    }
    return sum / Math.sqrt(power);
  };
  return draw(size, size, (x, y) => {
    const dust = hash(x, y, 67) - 0.5;
    const height = 0.8 * dust + around(x, y, 0.8, 71) + 0.2 * around(x, y, 3, 73);
    // Here and there a dark speck, as in paper made by hand.
    const depth = height - 3 * Math.max(0, around(x, y, 1, 79) - 0.8);
    return depth > 0
      ? [255, 243, 200, 255 * Math.min(0.7, depth * 0.72)]
      : [168, 102, 12, 255 * Math.min(0.75, -depth * 0.72)];
  });
}
