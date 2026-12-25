import type { Rings } from '../borders.ts';
import { pointAt } from './flat.ts';

/** A piece of a border. All along it lie the same two areas, or one area and what is beyond. */
export interface Arc {
  readonly points: Float64Array;
  /** The names of these areas. */
  readonly between: readonly string[];
}

export interface Shape {
  readonly name: string;
  readonly rings: Rings;
}

/** An area as the arcs around it. `~3` is the arc with the number 3, from its end to its start. */
export interface Outline {
  readonly name: string;
  readonly rings: readonly (readonly number[])[];
}

/**
 * Finds the pieces of border that neighbours share. When such a piece is drawn with fewer points, both
 * neighbours still fit together, without a gap and without lying over one another.
 */
export function arcsOf(shapes: readonly Shape[]): {
  readonly arcs: readonly Arc[];
  readonly outlines: readonly Outline[];
} {
  const numbers = new Map<string, number>();
  const numberOf = (x: number, y: number) => {
    const key = `${x} ${y}`;
    const number = numbers.get(key) ?? numbers.size;
    numbers.set(key, number);
    return number;
  };
  const rounds = shapes.map(({ name, rings }) => ({
    name,
    rings: rings.map((points) => ({ points, corners: cornersOf(points, numberOf) })),
  }));

  /** Two corners in either order. */
  const edgeOf = (one: number, other: number) =>
    Math.min(one, other) * numbers.size + Math.max(one, other);
  const beside = new Map<number, string[]>();
  const edgesAt = new Uint8Array(numbers.size);
  for (const { name, rings } of rounds) {
    for (const { corners } of rings) {
      for (const [n, from] of corners.entries()) {
        const to = Number(corners[(n + 1) % corners.length]);
        const names = beside.get(edgeOf(from, to));
        if (names) {
          names.push(name);
        } else {
          beside.set(edgeOf(from, to), [name]);
          for (const corner of [from, to]) edgesAt[corner] = Number(edgesAt[corner]) + 1;
        }
      }
    }
  }

  const arcs: Arc[] = [];
  /** The arcs by their first and by their last edge, with the corner from which that edge leaves. */
  const known = new Map<number, { readonly number: number; readonly from: number }[]>();

  function arcFor(points: Float64Array, corners: readonly number[]): number {
    const cornerAt = (n: number) => Number(corners.at(n));
    const [first, second, beforeLast, last] = [
      cornerAt(0),
      cornerAt(1),
      cornerAt(-2),
      cornerAt(-1),
    ];
    const edge = edgeOf(first, second);
    const same = known.get(edge)?.find(({ from }) => from === first);
    if (same) return same.number;
    const number = arcs.push({ points, between: beside.get(edge) ?? [] }) - 1;
    for (const [from, to, itself] of [
      [first, second, number],
      [last, beforeLast, ~number],
    ] as const) {
      const others = known.get(edgeOf(from, to)) ?? [];
      known.set(edgeOf(from, to), [...others, { number: itself, from }]);
    }
    return number;
  }

  const outlines = rounds.map(({ name, rings }) => ({
    name,
    rings: rings.map(({ points, corners }) =>
      piecesOf(corners, (corner) => edgesAt[corner] !== 2).map((places) =>
        arcFor(
          Float64Array.from(places.flatMap((n) => pointAt(points, n))),
          places.map((n) => Number(corners[n])),
        ),
      ),
    ),
  }));
  return { arcs, outlines };
}

/** The numbers of the corners of a ring. The file repeats the first one at the end. */
function cornersOf(points: Float64Array, numberOf: (x: number, y: number) => number): number[] {
  return Array.from({ length: points.length / 2 - 1 }, (_, n) => numberOf(...pointAt(points, n)));
}

/** Where to cut a ring: at each corner where borders meet. A ring without one stays whole. */
function piecesOf(corners: readonly number[], isMeeting: (corner: number) => boolean): number[][] {
  const count = corners.length;
  const cuts = corners.flatMap((corner, n) => (isMeeting(corner) ? [n] : []));
  // Its neighbour has to begin at the same corner.
  if (cuts.length === 0) cuts.push(corners.indexOf(corners.reduce((a, b) => Math.min(a, b))));
  return cuts.map((from, n) => {
    const to = cuts[n + 1] ?? Number(cuts[0]) + count;
    return Array.from({ length: to - from + 1 }, (_, step) => (from + step) % count);
  });
}

/** The points of a ring that is made of arcs. The first one comes again at the end. */
export function ringFrom(arcs: readonly Float64Array[], numbers: readonly number[]): Float64Array {
  const points = numbers.flatMap((number, n) => {
    const arc = pairsOf(arcs[number < 0 ? ~number : number] ?? new Float64Array());
    const inOrder = number < 0 ? arc.toReversed() : arc;
    return n === 0 ? inOrder : inOrder.slice(1);
  });
  return Float64Array.from(points.flat());
}

export function pairsOf(points: Float64Array): [x: number, y: number][] {
  return Array.from({ length: points.length / 2 }, (_, n) => pointAt(points, n));
}

/** The areas put together in groups: what is left is the border around each group. */
export function joined(
  { arcs, outlines }: { readonly arcs: readonly Arc[]; readonly outlines: readonly Outline[] },
  groupOf: (name: string) => string,
): Outline[] {
  const cornerAt = (number: number, isEnd: boolean) => {
    const points = arcs[number < 0 ? ~number : number]?.points ?? new Float64Array();
    return (isEnd === number < 0 ? points.subarray(0, 2) : points.subarray(-2)).join(' ');
  };
  return [...Map.groupBy(outlines, ({ name }) => groupOf(name))].map(([name, members]) => {
    const numbers = new Set(members.flatMap(({ rings }) => rings.flat()));
    // Between two members of the group lies an arc that one has forwards and the other backwards.
    const around = [...numbers].filter((number) => !numbers.has(~number));
    const from = Map.groupBy(around, (number) => cornerAt(number, false));
    const rings: number[][] = [];
    for (const starts of from.values()) {
      for (let next = starts.pop(); next !== undefined; next = starts.pop()) {
        const ring: number[] = [];
        for (let number: number | undefined = next; number !== undefined;) {
          ring.push(number);
          number = from.get(cornerAt(number, true))?.pop();
        }
        rings.push(ring);
      }
    }
    return { name, rings };
  });
}
