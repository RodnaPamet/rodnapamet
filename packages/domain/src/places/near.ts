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

/** The places closest to one of them, which is not its own neighbour. */
export const nearest = <Place extends Point>(
  places: Iterable<Place>,
  to: Place,
  count: number,
): Neighbour<Place>[] =>
  [...places]
    .filter((place) => place !== to)
    .map((place) => ({ place, kilometres: kilometresBetween(place, to) }))
    .toSorted((one, other) => one.kilometres - other.kilometres)
    .slice(0, count);
