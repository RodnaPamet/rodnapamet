import type { Catalogue, CatalogueAbroad } from '@rodnapamet/domain';
import { gzipSync } from 'node:zlib';
import { type Ground, regionOf } from './ground.ts';
import type { Frame } from './nature.ts';
import { type Part, stillOf, type View } from './still.ts';
import { tilesOf } from './tiles.ts';

export interface MapFile {
  /** Where it lies below the folder of the map. */
  readonly name: string;
  readonly bytes: Uint8Array;
}

interface Wishes {
  readonly catalogue: Catalogue;
  readonly abroad: CatalogueAbroad;
  readonly frame: Frame;
  readonly zooms: { readonly first: number; readonly last: number };
}

/**
 * The tiles of the large map, and a still picture of it for every region and land, with a list of the
 * part of the map that each of them shows.
 */
export function filesOf(ground: Ground, { catalogue, abroad, frame, zooms }: Wishes): MapFile[] {
  const landOf = new Map(abroad.areas.map(({ id, land }) => [id, land]));
  const inRegion = Map.groupBy(
    catalogue.settlements.filter(({ status }) => status !== 'merged'),
    ({ municipality }) => regionOf(municipality),
  );
  const inLand = Map.groupBy(abroad.settlements, ({ area }) => landOf.get(area));

  const stills: [string, View][] = [
    ...catalogue.regions.map(({ code, slug }): [string, View] => [
      `region/${slug}`,
      { region: code, places: inRegion.get(code) ?? [] },
    ]),
    ...abroad.lands.map(({ id }): [string, View] => [
      `land/${id}`,
      { places: inLand.get(id) ?? [] },
    ]),
  ];
  const drawn = stills.map(([name, view]) => ({ name, ...stillOf(ground, view) }));

  return [
    // Nobody but the site reads these, and it says that they are compressed (site-headers.ts).
    ...tilesOf(ground, frame, zooms).map(({ zoom, column, row, bytes }) => ({
      name: `tiles/${zoom}/${column}/${row}.pbf`,
      bytes: gzipSync(bytes, { level: 9 }),
    })),
    ...drawn.map(({ name, picture }) => ({
      name: `still/${name}.svg`,
      bytes: Buffer.from(picture),
    })),
    { name: 'still/parts.json', bytes: Buffer.from(partsOf(drawn)) },
  ];
}

/** A line for each, so that a change shows which pictures have moved. */
function partsOf(drawn: readonly { readonly name: string; readonly part: Part }[]): string {
  // A thousandth of a step on the smallest picture.
  const near = (value: number) => Number(value.toFixed(9));
  const lines = drawn.map(({ name, part: { left, top, width, height } }) => {
    const part = { left: near(left), top: near(top), width: near(width), height: near(height) };
    return `${JSON.stringify(name)}: ${JSON.stringify(part)}`;
  });
  return `{\n${lines.join(',\n')}\n}\n`;
}
