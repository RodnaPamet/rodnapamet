import { onFlatMap } from '@rodnapamet/domain';
import { MAP_COLOUR } from '@rodnapamet/ui/map-look';
import type { Rings } from '../borders.ts';
import { joined, ringFrom } from './arcs.ts';
import { cut } from './cut.ts';
import { type Drawn, type Ground, layersOf, LEVELS, regionOf } from './ground.ts';
import { simplify } from './simplify.ts';

/** What a still picture shows: a region with its places, or a land, which has no border here. */
export interface View {
  readonly region?: string;
  readonly places: readonly { readonly latitude: number; readonly longitude: number }[];
}

interface Square {
  readonly left: number;
  readonly top: number;
  readonly size: number;
}

/** The part of the flat map that a picture shows. */
export interface Part {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const [WIDTH, HEIGHT] = [1200, 800];
/** On a telephone the sides are cut off, so what matters stays within this part of it. */
const [SAFE_WIDTH, SAFE_HEIGHT] = [780, 720];
/**
 * How thick a place is drawn, and how far apart two have to be to stay two. Lands have thousands of
 * places, and theirs may touch.
 */
const DOT = { region: { size: 6, apart: 4 }, land: { size: 5, apart: 5 } };
/** No picture shows less than this part of the world's width: about thirty kilometres. */
const SMALLEST = 1e-3;

/**
 * The map of a page as a drawing. It stands on the page until somebody opens the map, so nobody has to
 * fetch the large one only to read the page. All around the region that is shown only the borders of
 * the other regions are drawn. With the part a page can put a mark of its own on the picture.
 */
export function stillOf(
  ground: Ground,
  { region, places }: View,
): { readonly picture: string; readonly part: Part } {
  const dots = places.map((place) => onFlatMap(place));
  const lines = ground.municipalities.arcs.map(({ points }) => points);
  const outlineOf = (isWanted: (municipality: string) => boolean) =>
    joined(ground.municipalities, (name) => (isWanted(name) ? 'wanted' : 'other'))
      .filter(({ name }) => name === 'wanted')
      .flatMap(({ rings }) => rings.map((numbers) => ringFrom(lines, numbers)));
  const chosenOne = outlineOf((name) => regionOf(name) === region);
  const shown = region === undefined ? dots.map((dot) => Float64Array.from(dot)) : chosenOne;
  if (shown.length === 0) throw new Error('There is nothing to show on this picture.');
  const { left, top, size } = squareAround(shown);
  const tolerance = size / WIDTH;
  const layers = layersOf(ground, tolerance);

  const pathOf = (drawn: readonly Drawn[]) => {
    const inside = drawn.map((each) => ({
      ...each,
      lines: each.lines.map((line) =>
        line.map((value, n) => (value - (n % 2 === 0 ? left : top)) / size),
      ),
    }));
    const tile = cut(inside, { zoom: 0, extent: WIDTH }).getTile(0, 0, 0);
    return tile?.features
      .flatMap(({ type, geometry }) =>
        type === 1 ? [] : geometry.map((line) => pathAlong(line, type === 3)),
      )
      .join('');
  };
  const fill = (colour: string, drawn: readonly Drawn[]) => {
    const path = pathOf(drawn);
    return path ? `<path fill="${colour}" d="${path}"/>` : '';
  };
  const stroke = (colour: string, width: number, path = '') =>
    path && `<path stroke="${colour}" stroke-width="${width}" d="${path}"/>`;
  const areaIn = (colour: string, rings: Rings) =>
    fill(colour, [{ type: 'Polygon', lines: simple(rings, tolerance), tags: {} }]);
  const bordersOf = (level: number) =>
    pathOf(layers.border.filter(({ tags }) => tags['level'] === level));
  const within = ground.municipalities.arcs.flatMap(
    ({ between: [one = '', other = ''], points }) =>
      region !== undefined && one.startsWith(region) && other.startsWith(region) ? [points] : [],
  );

  const dot = region === undefined ? DOT.land : DOT.region;
  const { water, land, area, chosen, border, place, town } = MAP_COLOUR;
  const picture = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${(WIDTH - HEIGHT) / 2} ${WIDTH} ${HEIGHT}" fill-rule="evenodd">`,
    `<path fill="${water}" d="M0 0h${WIDTH}v${WIDTH}H0z"/>`,
    fill(land, layers.land),
    areaIn(
      area,
      outlineOf(() => true),
    ),
    areaIn(chosen, chosenOne),
    fill(water, layers.lake),
    '<g fill="none" stroke-linejoin="round" stroke-linecap="round">',
    stroke(water, 2, pathOf(layers.river)),
    stroke(
      border,
      1,
      pathOf([{ type: 'MultiLineString', lines: simple(within, tolerance), tags: {} }]),
    ),
    stroke(border, 2.5, bordersOf(LEVELS.region)),
    stroke(border, 4, bordersOf(LEVELS.country)),
    stroke(
      region === undefined ? town : place,
      dot.size,
      dotsOf(
        dots.map(([x, y]) => [(x - left) / tolerance, (y - top) / tolerance]),
        dot.apart,
      ),
    ),
    '</g></svg>\n',
  ]
    .filter((line) => line !== '')
    .join('\n');
  // It is as wide as the square, and leaves out as much of it above as below.
  const height = (size * HEIGHT) / WIDTH;
  return { picture, part: { left, top: top + (size - height) / 2, width: size, height } };
}

const simple = (lines: Rings, tolerance: number) => lines.map((line) => simplify(line, tolerance));

/** The square of the map whose middle shows these lines. The picture is cut out of it. */
function squareAround(lines: Rings): Square {
  const [across, down] = [0, 1].map((first) => {
    let [least, most] = [1, 0];
    for (const line of lines) {
      for (let n = first; n < line.length; n += 2) {
        least = Math.min(least, Number(line[n]));
        most = Math.max(most, Number(line[n]));
      }
    }
    return { middle: (least + most) / 2, length: most - least };
  }) as [Side, Side];
  const size = Math.max(
    SMALLEST,
    WIDTH * Math.max(across.length / SAFE_WIDTH, down.length / SAFE_HEIGHT),
  );
  return { left: across.middle - size / 2, top: down.middle - size / 2, size };
}

interface Side {
  readonly middle: number;
  readonly length: number;
}

/** Each point as the step from the one before, which is shorter than where it is. */
function pathAlong(
  points: readonly (readonly [number, number, ...unknown[]])[],
  isClosed: boolean,
) {
  let [atX, atY] = [0, 0];
  const steps = points.map(([x, y], n) => {
    const step = `${n === 0 ? 'M' : n === 1 ? 'l' : ' '}${x - atX} ${y - atY}`;
    [atX, atY] = [x, y];
    return step;
  });
  return steps.join('').replaceAll(' -', '-') + (isClosed ? 'z' : '');
}

/** Row by row, because short steps that come again and again are what a compressed file is good at. */
function dotsOf(places: readonly (readonly [x: number, y: number])[], apart: number): string {
  const near = (value: number) => Math.round(value / apart) * apart;
  const dots = new Map(
    places.map(([x, y]) => [near(y) * WIDTH + near(x), [near(x), near(y)] as const]),
  );
  let [atX, atY] = [0, 0];
  return [...dots]
    .toSorted(([one], [other]) => one - other)
    .map(([, [x, y]]) => {
      const step = `m${x - atX} ${y - atY}h0`;
      [atX, atY] = [x, y];
      return step;
    })
    .join('');
}
