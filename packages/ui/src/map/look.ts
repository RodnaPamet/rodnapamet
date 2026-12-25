import { COLOUR } from '../tokens.ts';

// What the large map and the tool that draws its files (tooling/places) have to agree on.

/** The furthest west, south, east and north, in degrees: all places of the catalogue and some sea. */
export const MAP_FRAME = [18.5, 38.4, 32, 49.2] as const;

/** There are tiles for these zooms. Closer up, those of the last one are enlarged. */
export const MAP_ZOOMS = { first: 4, last: 8 } as const;

export const MAP_COLOUR = {
  water: '#a9c4bd',
  land: COLOUR.paper,
  area: COLOUR.mapFill,
  /** The region or municipality whose page it is. */
  chosen: COLOUR.mapActive,
  border: COLOUR.mapBorder,
  place: COLOUR.heading,
  /** Towns, and circles that stand for many places. */
  town: COLOUR.link,
} as const;
