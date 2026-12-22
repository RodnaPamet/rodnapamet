import { clothTile, GREEN, RED } from './cloth.ts';
import { edge, type Edge } from './edge.ts';
import { toWebp } from './image.ts';
import { grain, sheet } from './parchment.ts';
import { border, BORDER_SIZE, star, STAR_SIZE, toSvg } from './stitches.ts';

/** Everything is drawn at twice its size on the page, for sharp screens. */
const TILE = 1080;

const RED_EDGE = {
  cloth: RED,
  width: TILE,
  teeth: 27,
  trim: { colour: [205, 158, 38], width: 3.4, strength: 1 },
} as const satisfies Partial<Edge>;

const GREEN_EDGE = {
  cloth: GREEN,
  width: TILE,
  teeth: 25,
  trim: { colour: [58, 120, 104], width: 2.5, strength: 0.5 },
} as const satisfies Partial<Edge>;

export interface Texture {
  readonly name: string;
  readonly data: Buffer;
}

export async function makeTextures(): Promise<Texture[]> {
  const top = { side: 'top', height: 28, depth: 17, shadow: 0 } as const;
  const images = {
    'red-cloth': [clothTile(RED, TILE, 176), 72],
    'red-bottom': [edge({ ...RED_EDGE, side: 'bottom', height: 38, depth: 17, shadow: 9 }), 78],
    'red-top': [edge({ ...RED_EDGE, ...top }), 78],
    'green-cloth': [clothTile(GREEN, TILE, 188), 72],
    'green-bottom': [
      edge({ ...GREEN_EDGE, side: 'bottom', height: 60, depth: 19, shadow: 26 }),
      78,
    ],
    'green-top': [edge({ ...GREEN_EDGE, ...top }), 78],
    'paper-sheet': [sheet(800, 1200), 80],
    'paper-grain': [grain(256), 60, 40],
  } as const;
  return [
    ...(await Promise.all(
      Object.entries(images).map(async ([name, [image, quality, alphaQuality]]) => ({
        name: `${name}.webp`,
        data: await toWebp(image, quality, alphaQuality),
      })),
    )),
    { name: 'stitch-edge.svg', data: toSvg(BORDER_SIZE, border) },
    { name: 'stitch-star.svg', data: toSvg(STAR_SIZE, star) },
  ];
}
