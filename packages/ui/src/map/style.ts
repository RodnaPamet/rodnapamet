import type {
  ExpressionSpecification,
  LineLayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { COLOUR, FONT } from '../tokens.ts';
import { MAP_COLOUR, MAP_FRAME, MAP_ZOOMS } from './look.ts';

/** A town or a village as the map needs it. */
export interface MapPlace {
  readonly id: string;
  readonly name: string;
  readonly longitude: number;
  readonly latitude: number;
  readonly isTown: boolean;
}

/** The names of the parts of the style that something can be found or changed by. */
export const LAYER = { cluster: 'cluster', place: 'place', picked: 'picked' } as const;
export const PLACES = 'places';

/** From this zoom on every place stands alone. */
export const ALL_ALONE = 10;

/** Which place wears the ring. */
export const isPicked = (id = ''): ExpressionSpecification => ['==', ['get', 'id'], id];

const IS_CLUSTER: ExpressionSpecification = ['has', 'point_count'];
const IS_ALONE: ExpressionSpecification = ['!', IS_CLUSTER];
const IS_TOWN: ExpressionSpecification = ['get', 'isTown'];

/** Grows evenly between the zooms that are named: from 5 to 9 as in `growing(5, 1, 9, 3)`. */
const growing = (...stops: (number | ExpressionSpecification)[]): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  ...stops,
];

const border = (
  id: string,
  level: number,
  width: ExpressionSpecification,
  minzoom: number,
): LineLayerSpecification => ({
  id,
  type: 'line',
  source: 'ground',
  'source-layer': 'border',
  minzoom,
  filter: ['==', ['get', 'level'], level],
  layout: { 'line-join': 'round', 'line-cap': 'round' },
  paint: { 'line-color': MAP_COLOUR.border, 'line-width': width },
});

/**
 * Everything the map draws, from the ground up. The tiles and what stands in them come from
 * tooling/places, nothing from anywhere else: letters are drawn by the browser in the site's font.
 */
export function styleOfMap({
  tiles,
  places,
  chosen,
}: {
  /** Complete, because what fetches them does not know the address of the page. */
  readonly tiles: string;
  readonly places: readonly MapPlace[];
  /** The municipalities that are coloured. */
  readonly chosen: readonly string[];
}): StyleSpecification {
  return {
    version: 8,
    sources: {
      ground: {
        type: 'vector',
        tiles: [tiles],
        minzoom: MAP_ZOOMS.first,
        maxzoom: MAP_ZOOMS.last,
        bounds: [...MAP_FRAME],
      },
      [PLACES]: {
        type: 'geojson',
        cluster: true,
        clusterRadius: 44,
        clusterMaxZoom: ALL_ALONE - 1,
        data: {
          type: 'FeatureCollection',
          features: places.map(({ longitude, latitude, id, name, isTown }) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [longitude, latitude] },
            properties: { id, name, isTown },
          })),
        },
      },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': MAP_COLOUR.water } },
      {
        id: 'land',
        type: 'fill',
        source: 'ground',
        'source-layer': 'land',
        paint: { 'fill-color': MAP_COLOUR.land },
      },
      {
        id: 'area',
        type: 'fill',
        source: 'ground',
        'source-layer': 'area',
        paint: {
          // Otherwise a thin line of land shows between two neighbours.
          'fill-antialias': false,
          'fill-color': [
            'case',
            ['in', ['get', 'municipality'], ['literal', [...chosen]]],
            MAP_COLOUR.chosen,
            MAP_COLOUR.area,
          ],
        },
      },
      {
        id: 'river',
        type: 'line',
        source: 'ground',
        'source-layer': 'river',
        // They are drawn for the whole country. Close up they would run beside their beds.
        maxzoom: 10,
        paint: {
          'line-color': MAP_COLOUR.water,
          'line-width': growing(5, 0.6, 9, 2),
          'line-opacity': growing(9, 1, 10, 0),
        },
      },
      {
        id: 'lake',
        type: 'fill',
        source: 'ground',
        'source-layer': 'lake',
        paint: { 'fill-color': MAP_COLOUR.water },
      },
      border('municipality', 2, growing(6, 0.2, 8, 0.6, 11, 1.2), 6),
      border('region', 1, growing(5, 0.8, 8, 2, 11, 3), MAP_ZOOMS.first),
      border('country', 0, growing(5, 1.2, 8, 3, 11, 4), MAP_ZOOMS.first),
      {
        id: LAYER.cluster,
        type: 'circle',
        source: PLACES,
        filter: IS_CLUSTER,
        paint: {
          'circle-color': MAP_COLOUR.town,
          'circle-stroke-color': MAP_COLOUR.place,
          'circle-stroke-width': 1.5,
          'circle-radius': ['step', ['get', 'point_count'], 13, 30, 16, 100, 20, 500, 25],
        },
      },
      {
        id: LAYER.place,
        type: 'circle',
        source: PLACES,
        filter: IS_ALONE,
        paint: {
          'circle-color': ['case', IS_TOWN, MAP_COLOUR.town, MAP_COLOUR.place],
          'circle-stroke-color': ['case', IS_TOWN, MAP_COLOUR.place, COLOUR.inkSoft],
          'circle-stroke-width': 1.2,
          'circle-radius': growing(6, ['case', IS_TOWN, 5, 3], 11, ['case', IS_TOWN, 8, 5]),
        },
      },
      {
        id: LAYER.picked,
        type: 'circle',
        source: PLACES,
        filter: isPicked(),
        paint: {
          'circle-opacity': 0,
          'circle-radius': 13,
          'circle-stroke-color': COLOUR.white,
          'circle-stroke-width': 3,
        },
      },
      {
        id: 'name',
        type: 'symbol',
        source: PLACES,
        filter: IS_ALONE,
        minzoom: 7,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': [FONT.text],
          'text-size': growing(7, 13, 11, 17),
          // Wherever there is room beside the point. Where there is none, the point stays alone.
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
          'text-radial-offset': 0.6,
          'text-optional': true,
        },
        paint: {
          'text-color': COLOUR.white,
          'text-halo-color': 'rgba(0, 0, 0, 0.75)',
          'text-halo-width': 1.4,
        },
      },
      // The last layer gets its place first, so the names keep clear of the numbers.
      {
        id: 'count',
        type: 'symbol',
        source: PLACES,
        filter: IS_CLUSTER,
        layout: {
          'text-field': ['get', 'point_count'],
          'text-font': [FONT.text],
          'text-size': 15,
          'text-allow-overlap': true,
          'text-padding': 10,
        },
        paint: { 'text-color': COLOUR.white },
      },
    ],
  };
}
