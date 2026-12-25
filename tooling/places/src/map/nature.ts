import { onFlatMap } from '@rodnapamet/domain';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Shape } from './arcs.ts';

/** What the files of Natural Earth say about the lands around Bulgaria. docs/places.md tells where they are. */
export interface Nature {
  readonly countries: readonly Shape[];
  readonly lakes: readonly Shape[];
  readonly rivers: readonly River[];
}

export interface River {
  readonly points: Float64Array;
  /** 0 for the largest rivers in the world, more for smaller ones. */
  readonly rank: number;
}

/** Degrees: west, south, east, north. */
export type Frame = readonly [west: number, south: number, east: number, north: number];

type Position = readonly [longitude: number, latitude: number];

type Geometry =
  | { readonly type: 'Polygon' | 'MultiLineString'; readonly coordinates: readonly Position[][] }
  | { readonly type: 'MultiPolygon'; readonly coordinates: readonly Position[][][] }
  | { readonly type: 'LineString'; readonly coordinates: readonly Position[] };

interface Feature {
  readonly properties: Readonly<Record<string, string | number | null>>;
  readonly geometry: Geometry | null;
}

/** The names of the files. The countries are drawn as Germany sees them, which is as Bulgaria does. */
const FILES = {
  countries: ['ne_10m_admin_0_countries_deu'],
  lakes: ['ne_10m_lakes', 'ne_10m_lakes_europe'],
  rivers: ['ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'],
} as const;

export function readNature(folder: string, frame: Frame): Nature {
  const read = (names: readonly string[]) =>
    names
      .flatMap((name) => {
        const text = readFileSync(path.join(folder, `${name}.geojson`), 'utf8');
        return (JSON.parse(text) as { readonly features: readonly Feature[] }).features;
      })
      .map(({ properties, geometry }) => ({ properties, lines: linesOf(geometry) }))
      .filter(({ lines }) => lines.some((line) => reaches(line, frame)));
  const areas = (names: readonly string[], key: string) =>
    read(names).map(({ properties, lines }) => ({
      name: String(properties[key]),
      rings: lines.map(flat),
    }));

  return {
    countries: areas(FILES.countries, 'ADM0_A3'),
    lakes: areas(FILES.lakes, 'ne_id'),
    rivers: read(FILES.rivers).flatMap(({ properties, lines }) =>
      lines.map((line) => ({ points: flat(line), rank: Number(properties['scalerank']) })),
    ),
  };
}

function linesOf(geometry: Geometry | null): readonly (readonly Position[])[] {
  switch (geometry?.type) {
    case undefined:
      return [];
    case 'LineString':
      return [geometry.coordinates];
    case 'Polygon':
    case 'MultiLineString':
      return geometry.coordinates;
    case 'MultiPolygon':
      return geometry.coordinates.flat();
  }
}

function reaches(line: readonly Position[], [west, south, east, north]: Frame): boolean {
  const longitudes = line.map(([longitude]) => longitude);
  const latitudes = line.map(([, latitude]) => latitude);
  const least = (numbers: readonly number[]) => numbers.reduce((a, b) => Math.min(a, b), Infinity);
  const most = (numbers: readonly number[]) => numbers.reduce((a, b) => Math.max(a, b), -Infinity);
  return (
    least(longitudes) < east &&
    most(longitudes) > west &&
    least(latitudes) < north &&
    most(latitudes) > south
  );
}

const flat = (line: readonly Position[]) =>
  Float64Array.from(line.flatMap(([longitude, latitude]) => onFlatMap({ latitude, longitude })));
