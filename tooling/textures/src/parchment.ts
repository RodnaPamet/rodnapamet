import { colourAt, type Ramp } from './colour.ts';
import { draw, type Image } from './image.ts';
import { clouds, hash, noise } from './noise.ts';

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

/** The rough surface: a small tile of light and dark specks that lies over the sheet. */
export function grain(size: number): Image {
  return draw(size, size, (x, y) => {
    const fine = hash(x, y, 71) - 0.5;
    const soft = noise(x / 2, y / 2, size / 2, size / 2, 73) - 0.5;
    const fibre = noise(x / 8, y / 2, size / 8, size / 2, 79) - 0.5;
    const height = 0.4 * fine + 0.7 * soft + 0.25 * fibre;
    return height > 0
      ? [255, 247, 218, 255 * Math.min(0.45, height * 0.75)]
      : [150, 86, 18, 255 * Math.min(0.6, -height * 0.8)];
  });
}
