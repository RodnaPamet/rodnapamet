import { GeoJSONVT } from '@maplibre/geojson-vt';
import { pairsOf } from './arcs.ts';
import type { Drawn } from './ground.ts';

/**
 * Cuts what is drawn into the squares of one zoom, with positions in whole steps from 0 to `extent`.
 * It is simplified before, along the borders that two areas share. This tool would simplify each area
 * by itself and leave gaps between them.
 */
export const cut = (drawn: readonly Drawn[], { zoom, extent }: { zoom: number; extent: number }) =>
  new GeoJSONVT(
    {
      type: 'FeatureCollection',
      features: drawn.map(({ type, lines, tags }) => ({
        type: 'Feature',
        properties: tags,
        geometry: { type, coordinates: lines.map(pairsOf) },
      })),
    },
    {
      coordinates: 'unitSquare',
      wrap: false,
      tolerance: 0,
      maxZoom: zoom,
      indexMaxZoom: zoom,
      extent,
      // Enough that the edges of the squares cannot be seen under a thick line.
      buffer: extent / 64,
    },
  );
