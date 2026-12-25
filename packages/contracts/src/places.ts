import {
  COUNTRIES_ABROAD,
  SETTLEMENT_KINDS,
  SETTLEMENT_STATUSES,
  type CountryAbroad,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { language } from './fields.ts';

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

export type PlaceOnMap = z.infer<ReturnType<typeof placeOnMap>>;
export type MunicipalityOnMap = z.infer<ReturnType<typeof municipalityOnMap>>;
export type PlacesOnMap = z.infer<(typeof listPlacePoints)['response']>;
