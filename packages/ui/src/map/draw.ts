import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
import { FONT } from '../tokens.ts';
import { MAP_FRAME, MAP_ZOOMS } from './look.ts';
import { ALL_ALONE, isPicked, LAYER, type MapPlace, PLACES, styleOfMap } from './style.ts';

export interface MapContent {
  /** All of them, also those far away. */
  readonly places: readonly MapPlace[];
  /** Which places the map shows first. */
  readonly first: readonly MapPlace[];
  /** The municipalities that are coloured. */
  readonly chosen: readonly string[];
}

export interface DrawnMap {
  readonly closer: () => void;
  readonly farther: () => void;
  /** Puts a ring around a place, or takes it away. */
  readonly pick: (id: string | undefined) => void;
  readonly remove: () => void;
}

/** A finger covers more than a dot. */
const FINGER = 10;

/** The font lies in one file for Latin and one for Cyrillic letters. */
const A_LETTER_OF_EACH_FILE = String.fromCodePoint(0x41, 0x410);

/** The least frame that holds the places: west, south, east and north. */
export function frameOf(places: readonly MapPlace[]): [number, number, number, number] {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { longitude, latitude } of places) {
    west = Math.min(west, longitude);
    south = Math.min(south, latitude);
    east = Math.max(east, longitude);
    north = Math.max(north, latitude);
  }
  return west > east ? [...MAP_FRAME] : [west, south, east, north];
}

/**
 * Draws the large map into a box. The library that does it is larger than the rest of the site, so
 * it comes only now. Fails where a browser can not draw it.
 */
export async function drawMap({
  box,
  tiles,
  label,
  content,
  onPick,
}: {
  readonly box: HTMLElement;
  /** Where our tiles lie on this server, with {z}, {x} and {y} in it. */
  readonly tiles: string;
  /** What the map is called for those who can not see it. */
  readonly label: string;
  readonly content: Promise<MapContent>;
  /** Somebody touched a place, or the ground between them. */
  readonly onPick: (id: string | undefined) => void;
}): Promise<DrawnMap> {
  const [library, { places, first, chosen }] = await Promise.all([
    import('maplibre-gl'),
    content,
    // Letters that are drawn before the font is there would stay in another one.
    document.fonts.load(`20px '${FONT.text}'`, A_LETTER_OF_EACH_FILE),
  ]);
  library.setWorkerUrl(
    new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString(),
  );
  const map = new library.Map({
    container: box,
    style: styleOfMap({ tiles: `${window.location.origin}${tiles}`, places, chosen }),
    bounds: frameOf(first),
    fitBoundsOptions: { padding: 40, maxZoom: ALL_ALONE },
    maxBounds: [...MAP_FRAME],
    minZoom: MAP_ZOOMS.first,
    maxZoom: 12,
    // North stays up. Turning the map helps nobody to find a village, and is hard to undo.
    dragRotate: false,
    maxPitch: 0,
    // The sources are named beside the map.
    attributionControl: false,
    fadeDuration: 0,
    locale: { 'Map.Title': label },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  const under = ({ point: { x, y } }: MapMouseEvent) =>
    map.queryRenderedFeatures(
      [
        [x - FINGER, y - FINGER],
        [x + FINGER, y + FINGER],
      ],
      { layers: [LAYER.cluster, LAYER.place] },
    )[0];

  map.on('click', (event) => {
    const { cluster_id: cluster, id } = (under(event)?.properties ?? {}) as {
      cluster_id?: number;
      id?: string;
    };
    onPick(id);
    // What there is to say about the place may cover the edge, so the place goes to the middle.
    if (id !== undefined) map.easeTo({ center: event.lngLat });
    if (cluster === undefined) return;
    void map
      .getSource<GeoJSONSource>(PLACES)
      ?.getClusterExpansionZoom(cluster)
      .then((zoom) => map.easeTo({ center: event.lngLat, zoom }));
  });
  map.on('mousemove', (event) => {
    map.getCanvas().style.cursor = under(event) ? 'pointer' : '';
  });

  await map.once('load');
  return {
    closer: () => map.zoomIn(),
    farther: () => map.zoomOut(),
    pick: (id) => map.setFilter(LAYER.picked, isPicked(id)),
    remove: () => {
      map.remove();
    },
  };
}
