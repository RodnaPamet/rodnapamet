/** Where something is, in degrees: north of the equator and east of Greenwich. */
export interface Point {
  readonly latitude: number;
  readonly longitude: number;
}

const EARTH_IN_KILOMETRES = 6371;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** As the crow flies. */
export function kilometresBetween(one: Point, other: Point): number {
  const north = Math.sin(radians(other.latitude - one.latitude) / 2);
  const east = Math.sin(radians(other.longitude - one.longitude) / 2);
  const part =
    north ** 2 + Math.cos(radians(one.latitude)) * Math.cos(radians(other.latitude)) * east ** 2;
  return 2 * EARTH_IN_KILOMETRES * Math.asin(Math.sqrt(part));
}

export interface Neighbour<Place> {
  readonly place: Place;
  readonly kilometres: number;
}

/**
 * The places closest to one of them, which is not its own neighbour. Every page of a settlement asks this
 * about all others, so it passes over the list once. Most places are too far north or south to be worth
 * the longer sum.
 */
export function nearest<Place extends Point & { readonly id: string }>(
  places: Iterable<Place>,
  to: Place,
  count: number,
): Neighbour<Place>[] {
  const closest: Neighbour<Place>[] = [];
  for (const place of places) {
    const farthest = closest.length < count ? Infinity : (closest.at(-1)?.kilometres ?? 0);
    if (northOrSouth(place, to) > farthest + ROUNDED || place.id === to.id) continue;
    const kilometres = kilometresBetween(place, to);
    const after = closest.findIndex((other) => other.kilometres > kilometres);
    closest.splice(after === -1 ? closest.length : after, 0, { place, kilometres });
    closest.splice(count);
  }
  return closest;
}

/** Two ways that are equally long can come out of the sums a hair apart. This is a metre. */
const ROUNDED = 0.001;

/** The part of the way that goes north or south. The whole way is never shorter. */
const northOrSouth = (one: Point, other: Point) =>
  EARTH_IN_KILOMETRES * Math.abs(radians(one.latitude - other.latitude));
