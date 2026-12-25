import {
  COUNTRIES_ABROAD,
  LONGEST_QUESTION,
  SETTLEMENT_KINDS,
  SETTLEMENT_STATUSES,
  type CountryAbroad,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { language, line } from './fields.ts';

const ABROAD = Object.keys(COUNTRIES_ABROAD) as CountryAbroad[];

const placeOnMap = () =>
  z.object({
    id: z.string(),
    name: z.string(),
    kind: z.enum(SETTLEMENT_KINDS),
    status: z.enum(SETTLEMENT_STATUSES),
    latitude: z.number(),
    longitude: z.number(),
  });

const municipalityOnMap = () =>
  z.object({
    id: z.string(),
    name: z.string(),
    /** Its own within the region or land: together they are the address of its page. */
    slug: z.string(),
    country: z.enum(['BG', ...ABROAD]),
    whole: z.object({ kind: z.enum(['region', 'land']), slug: z.string() }),
    places: z.array(placeOnMap()),
  });

/**
 * All places at once, because whoever opens the map can go anywhere on it. The answer is about a
 * megabyte, a fifth of that on its way, and stays in the browser for a while.
 */
export const listPlacePoints = defineContract({
  method: 'GET',
  path: '/api/v1/place-points',
  summary: 'Every town and village that has a point on the map, by municipality',
  query: z.object({ language: language() }),
  response: z.object({ municipalities: z.array(municipalityOnMap()) }),
});

const areaOfPlace = () => z.object({ name: z.string(), nameLatin: z.string() });

const foundPlace = () =>
  z.object({
    id: z.string(),
    /** What Bulgarians call it today. */
    name: z.string(),
    nameLatin: z.string(),
    kind: z.enum(SETTLEMENT_KINDS),
    status: z.enum(SETTLEMENT_STATUSES),
    /** Many places have the same name, so where one is belongs to every answer. */
    municipality: areaOfPlace().nullable(),
    /** Abroad this is the land, such as Бесарабия. */
    region: areaOfPlace().nullable(),
    country: z.enum(['BG', ...ABROAD]).nullable(),
    /** The name that fits what was typed, if that is not the one of today. */
    foundBy: z
      .object({ name: z.string(), kind: z.enum(['former', 'local', 'foreign']) })
      .nullable(),
  });

/** For a box to type into, on the site and in the app. The most likely place comes first. */
export const searchPlaces = defineContract({
  method: 'GET',
  path: '/api/v1/places',
  summary: 'The places that somebody may mean who typed this, by any name in any letters',
  query: z.object({ typed: line(LONGEST_QUESTION) }),
  response: z.object({
    places: z.array(foundPlace()),
    /** There are others, which more letters would bring. */
    hasMore: z.boolean(),
  }),
});

export type FoundPlace = z.infer<ReturnType<typeof foundPlace>>;
export type FoundPlaces = z.infer<(typeof searchPlaces)['response']>;
export type PlaceOnMap = z.infer<ReturnType<typeof placeOnMap>>;
export type MunicipalityOnMap = z.infer<ReturnType<typeof municipalityOnMap>>;
export type PlacesOnMap = z.infer<(typeof listPlacePoints)['response']>;
