import { pointAt } from './flat.ts';

/**
 * Leaves out the points of a line that lie so close to the rest that nobody sees the difference: the
 * method of Ramer, Douglas and Peucker. The two ends stay.
 */
export function simplify(points: Float64Array, tolerance: number): Float64Array {
  const last = points.length / 2 - 1;
  const stays = new Uint8Array(last + 1);
  stays[0] = 1;
  stays[last] = 1;
  const spans: [from: number, to: number][] = [[0, last]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to] = span;
    const [furthest, distance] = furthestIn(points, from, to);
    if (distance <= tolerance) continue;
    stays[furthest] = 1;
    spans.push([from, furthest], [furthest, to]);
  }
  return points.filter((_, n) => stays[n >> 1] === 1);
}

/** The point between two others that lies furthest from the line between them. */
function furthestIn(points: Float64Array, from: number, to: number): [n: number, distance: number] {
  const [fromX, fromY] = pointAt(points, from);
  const [toX, toY] = pointAt(points, to);
  const [dx, dy] = [toX - fromX, toY - fromY];
  const length = dx * dx + dy * dy;
  let [furthest, distance] = [from, 0];
  for (let n = from + 1; n < to; n += 1) {
    const [x, y] = pointAt(points, n);
    // In a ring both ends are the same point, so there is no line.
    const along = length === 0 ? 0 : ((x - fromX) * dx + (y - fromY) * dy) / length;
    const part = Math.min(1, Math.max(0, along));
    const away = Math.hypot(x - fromX - part * dx, y - fromY - part * dy);
    if (away > distance) [furthest, distance] = [n, away];
  }
  return [furthest, distance];
}
