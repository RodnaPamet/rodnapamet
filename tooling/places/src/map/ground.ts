import { onFlatMap } from '@rodnapamet/domain';
import { toDegrees, type Rings } from '../borders.ts';
import { arcsOf, pairsOf, ringFrom, type Arc, type Outline, type Shape } from './arcs.ts';
import { pointAt } from './flat.ts';
import type { Nature, River } from './nature.ts';
import { simplify } from './simplify.ts';

/** Areas that fit together, as the pieces of border between them. */
interface Areas {
  readonly arcs: readonly Arc[];
  readonly outlines: readonly Outline[];
}

/** Everything that the map shows below the places, each point as `onFlatMap` gives it. */
export interface Ground {
  readonly municipalities: Areas;
  /** The lands around Bulgaria, and what lies below it. */
  readonly countries: Areas;
  readonly lakes: readonly Shape[];
  readonly rivers: readonly River[];
}

/** The code of Bulgaria in Natural Earth. */
const BULGARIA = 'BGR';
/** Finer than anybody can see, though not as fine as the file: about nine metres. */
const FINEST = 3e-7;
const MIDDLE_OF_BULGARIA = onFlatMap({ latitude: 42.75, longitude: 25.5 });

/**
 * The institute draws Bulgaria much finer than Natural Earth draws its neighbours, so there would be
 * gaps between them. To fill these, the Bulgaria of Natural Earth lies below that of the institute,
 * but without its coast, which would stick out into the sea.
 */
export function groundOf(
  municipalities: readonly { readonly code: string; readonly borders: Rings }[],
  { countries, lakes, rivers }: Nature,
): Ground {
  const ours = arcsOf(municipalities.map(({ code, borders }) => ({ name: code, rings: borders })));
  const theirs = arcsOf(countries);
  return {
    municipalities: {
      ...ours,
      arcs: ours.arcs.map(({ points, between }) => ({
        between,
        points: simplify(
          Float64Array.from(pairsOf(points).flatMap((pair) => onFlatMap(toDegrees(pair)))),
          FINEST,
        ),
      })),
    },
    countries: {
      ...theirs,
      arcs: theirs.arcs.map((arc) =>
        arc.between.join(' ') === BULGARIA ? { ...arc, points: aroundTheMiddle(arc.points) } : arc,
      ),
    },
    lakes,
    rivers,
  };
}

const aroundTheMiddle = (coast: Float64Array) =>
  Float64Array.from([...coast.subarray(0, 2), ...MIDDLE_OF_BULGARIA, ...coast.subarray(-2)]);

/** What stands on every tile, from the bottom to the top. packages/ui says how it looks. */
export type Layers = Readonly<
  Record<'land' | 'area' | 'lake' | 'river' | 'border', readonly Drawn[]>
>;

/** A polygon with its holes, or some lines. */
export interface Drawn {
  readonly type: 'Polygon' | 'MultiLineString';
  readonly lines: readonly Float64Array[];
  readonly tags: Readonly<Record<string, string | number>>;
}

/** The kinds of border, by how much they matter. */
export const LEVELS = { country: 0, region: 1, municipality: 2 } as const;

/** A municipality has the code of its region with two digits behind it, such as GAB05. */
export const regionOf = (municipality: string) => municipality.slice(0, 3);

/** The ground with only as many points as can be seen at a distance. */
export function layersOf(ground: Ground, tolerance: number): Layers {
  const drawn = ({ arcs, outlines }: Areas) => {
    const lines = arcs.map(({ points }) => simplify(points, tolerance));
    const polygons = (tagsOf: (name: string) => Drawn['tags']) =>
      outlines.flatMap(({ name, rings }) =>
        polygonsOf(rings.map((numbers) => ringFrom(lines, numbers))).map((polygon) => ({
          type: 'Polygon' as const,
          lines: polygon,
          tags: tagsOf(name),
        })),
      );
    return { lines, polygons };
  };
  const ours = drawn(ground.municipalities);
  const theirs = drawn(ground.countries);
  const simple = (rings: Rings) => rings.map((ring) => simplify(ring, tolerance));
  const borders = [
    ...ground.municipalities.arcs.map(({ between: [one = '', other] }, n) => ({
      line: ours.lines[n],
      level: levelBetween(one, other),
    })),
    ...ground.countries.arcs.flatMap(({ between }, n) =>
      between.length === 2 && !between.includes(BULGARIA)
        ? [{ line: theirs.lines[n], level: LEVELS.country }]
        : [],
    ),
  ];

  return {
    land: theirs.polygons(() => ({})),
    area: ours.polygons((name) => ({ region: regionOf(name), municipality: name })),
    lake: ground.lakes.flatMap(({ rings }) =>
      polygonsOf(simple(rings)).map((lines) => ({ type: 'Polygon' as const, lines, tags: {} })),
    ),
    river: ranked(ground.rivers).map(([rank, rivers]) => ({
      type: 'MultiLineString',
      lines: simple(rivers.map(({ points }) => points)),
      tags: { rank },
    })),
    border: Object.values(LEVELS).map((level) => ({
      type: 'MultiLineString',
      lines: borders.flatMap((border) =>
        border.level === level && border.line ? [border.line] : [],
      ),
      tags: { level },
    })),
  };
}

function levelBetween(one: string, other: string | undefined): number {
  if (other === undefined) return LEVELS.country;
  return regionOf(one) === regionOf(other) ? LEVELS.municipality : LEVELS.region;
}

const ranked = (rivers: readonly River[]) =>
  [...Map.groupBy(rivers, ({ rank }) => rank)].sort(([one], [other]) => one - other);

/**
 * Puts each hole behind the ring that it is in. The files write an area as one ring after another,
 * and the holes go round the other way. Rings too small to be seen are left out.
 */
function polygonsOf(rings: Rings): Rings[] {
  const [first] = rings;
  const polygons: Float64Array[][] = [];
  for (const ring of rings) {
    if (first && isClockwise(ring) === isClockwise(first)) polygons.push([ring]);
    else polygons.at(-1)?.push(ring);
  }
  const canBeSeen = (ring: Float64Array) => ring.length >= 8;
  return polygons
    .filter(([outer]) => outer !== undefined && canBeSeen(outer))
    .map((polygon) => polygon.filter(canBeSeen));
}

function isClockwise(ring: Float64Array): boolean {
  let area = 0;
  for (let n = 1; n < ring.length / 2; n += 1) {
    const [[x, y], [nextX, nextY]] = [pointAt(ring, n - 1), pointAt(ring, n)];
    area += x * nextY - nextX * y;
  }
  return area > 0;
}
