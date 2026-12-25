import path from 'node:path';
import type { Settlement } from '@rodnapamet/domain';
import { toMetres } from '../borders.ts';
import { readTabs } from './tables.ts';

/** A populated place of GeoNames with everything that it is called there. */
export interface GeoPlace {
  readonly names: readonly string[];
  /** The names for which GeoNames gives no language. The former ones are among them. */
  readonly untagged: readonly string[];
  readonly latitude: number;
  readonly longitude: number;
}

/** Reads the two files of a country, which docs/places.md tells how to get. */
export function readGeoNames(folder: string): GeoPlace[] {
  const others = Map.groupBy(
    readTabs(path.join(folder, 'names.txt')).map(([, place = '', language = '', name = '']) => ({
      place,
      language,
      name,
    })),
    ({ place }) => place,
  );
  return readTabs(path.join(folder, 'places.txt'))
    .filter((row) => row[6] === 'P')
    .map(([id = '', name = '', plain = '', , latitude, longitude]) => {
      const alternate = others.get(id) ?? [];
      return {
        names: [name, plain, ...alternate.map((one) => one.name)],
        untagged: alternate.filter(({ language }) => language === '').map((one) => one.name),
        latitude: Number(latitude),
        longitude: Number(longitude),
      };
    });
}

/** GeoNames puts a village at its middle or at the edge of its land, and rounds. */
const NEAR = 6_000;

/**
 * Whose names they are. GeoNames does not know the numbers of the state, so a place is the nearest
 * settlement around it with the same present name. A place without one is left out.
 */
export function settlementOf(
  settlements: readonly Settlement[],
): (place: GeoPlace) => Settlement | undefined {
  const byName = Map.groupBy(
    settlements.flatMap((settlement) => {
      const at = toMetres(settlement);
      const { name, nameLatin } = settlement;
      return [name, nameLatin].map((one) => ({ name: one.toLowerCase(), settlement, at }));
    }),
    ({ name }) => name,
  );
  return (place) => {
    const [x, y] = toMetres(place);
    const [nearest] = [...new Set(place.names.map((name) => name.toLowerCase()))]
      .flatMap((name) => byName.get(name) ?? [])
      .map(({ settlement, at }) => ({ settlement, far: Math.hypot(at[0] - x, at[1] - y) }))
      .filter(({ far }) => far <= NEAR)
      .sort((one, other) => one.far - other.far);
    return nearest?.settlement;
  };
}
