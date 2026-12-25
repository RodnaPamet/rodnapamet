import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ringsOf } from '../../src/borders.ts';
import { type Ground, groundOf } from '../../src/map/ground.ts';
import { type Frame, readNature } from '../../src/map/nature.ts';
import { areaOf, newFolder, square } from '../world.ts';

type Corners = ReturnType<typeof square>;

interface Written {
  readonly type: string;
  readonly coordinates: unknown;
}

const feature = (properties: Record<string, unknown>, geometry: Written | null) => ({
  type: 'Feature',
  properties,
  geometry,
});
const area = (...rings: Corners[]): Written => ({ type: 'Polygon', coordinates: rings });

/** The lands around: Bulgaria is a square with sea in the south and the east. */
const COUNTRIES = [
  feature({ ADM0_A3: 'BGR' }, area(square([26, 41], [28, 43]))),
  feature(
    { ADM0_A3: 'ROU' },
    {
      type: 'MultiPolygon',
      coordinates: [[square([26, 43], [28, 45])], [square([29, 44], [29.5, 44.5])]],
    },
  ),
  feature({ ADM0_A3: 'SRB' }, area([...square([24, 43], [26, 45])])),
  feature({ ADM0_A3: 'ISL' }, area(square([-20, 63], [-15, 66]))),
  feature({ ADM0_A3: 'ATL' }, null),
];
const LAKES = [
  feature(
    { ne_id: 1 },
    area(square([24.5, 43.5], [25.5, 44.5]), square([24.9, 43.9], [25.1, 44.1]).toReversed()),
  ),
  feature({ ne_id: 2 }, area(square([24.2, 43.1], [24.200001, 43.100001]))),
];
const RIVERS = [
  feature(
    { scalerank: 6 },
    {
      type: 'LineString',
      coordinates: [
        [26.1, 44],
        [27, 44.5],
        [27.9, 44],
      ],
    },
  ),
  feature(
    { scalerank: 2 },
    {
      type: 'MultiLineString',
      coordinates: [
        [
          [24, 43.05],
          [27, 43.05],
        ],
        [
          [27, 43.05],
          [28.5, 43.05],
        ],
      ],
    },
  ),
];

/** Writes the files of Natural Earth into the folder `nature` of this folder. */
export function writeNature(folder: string): string {
  const nature = path.join(folder, 'nature');
  mkdirSync(nature);
  const files = {
    ne_10m_admin_0_countries_deu: COUNTRIES,
    ne_10m_lakes: LAKES,
    ne_10m_lakes_europe: [],
    ne_10m_rivers_europe: [],
    ne_10m_rivers_lake_centerlines: RIVERS,
  };
  for (const [name, features] of Object.entries(files)) {
    writeFileSync(path.join(nature, `${name}.geojson`), JSON.stringify({ features }));
  }
  return nature;
}

export const FRAME: Frame = [24, 41, 30, 45];

/** Two regions of two municipalities each. Within one of them lies a fifth, as Sofia does. */
const MUNICIPALITIES = [
  { code: 'BGS01', area: [[square([26, 41], [27, 42])]] },
  { code: 'BGS02', area: [[square([27, 41], [28, 42])]] },
  {
    code: 'VAR01',
    area: [
      [square([26, 42], [27, 43]), square([26.4, 42.4], [26.6, 42.6]).toReversed()],
      [square([27.9, 43.1], [27.95, 43.15])],
    ],
  },
  { code: 'VAR02', area: [[square([27, 42], [28, 43])]] },
  { code: 'SOF46', area: [[square([26.4, 42.4], [26.6, 42.6])]] },
] as const;

export const smallNature = () => readNature(writeNature(newFolder()), FRAME);

export const smallGround = (): Ground =>
  groundOf(
    MUNICIPALITIES.map(({ code, area: parts }) => ({ code, borders: ringsOf(areaOf(parts)) })),
    smallNature(),
  );
