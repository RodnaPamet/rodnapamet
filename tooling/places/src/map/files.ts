import type { Catalogue, CatalogueAbroad } from '@rodnapamet/domain';
import { gzipSync } from 'node:zlib';
import { type Ground, regionOf } from './ground.ts';
import type { Frame } from './nature.ts';
import { stillOf } from './still.ts';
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

/** The tiles of the large map, and a still picture of it for every region and land. */
export function filesOf(ground: Ground, { catalogue, abroad, frame, zooms }: Wishes): MapFile[] {
  const drawing = (name: string, view: Parameters<typeof stillOf>[1]) => ({
    name: `still/${name}.svg`,
    bytes: Buffer.from(stillOf(ground, view)),
  });
  const landOf = new Map(abroad.areas.map(({ id, land }) => [id, land]));
  const inRegion = Map.groupBy(
    catalogue.settlements.filter(({ status }) => status !== 'merged'),
    ({ municipality }) => regionOf(municipality),
  );
  const inLand = Map.groupBy(abroad.settlements, ({ area }) => landOf.get(area));

  return [
    // Nobody but the site reads these, and it says that they are compressed (site-headers.ts).
    ...tilesOf(ground, frame, zooms).map(({ zoom, column, row, bytes }) => ({
      name: `tiles/${zoom}/${column}/${row}.pbf`,
      bytes: gzipSync(bytes, { level: 9 }),
    })),
    ...catalogue.regions.map(({ code, slug }) =>
      drawing(`region/${slug}`, { region: code, places: inRegion.get(code) ?? [] }),
    ),
    ...abroad.lands.map(({ id }) => drawing(`land/${id}`, { places: inLand.get(id) ?? [] })),
  ];
}
