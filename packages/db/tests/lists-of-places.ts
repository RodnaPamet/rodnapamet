import type {
  Catalogue,
  CatalogueAbroad,
  PlaceName,
  Settlement,
  SettlementAbroad,
} from '@rodnapamet/domain';
import type { ListsOfPlaces } from '../src/places.ts';

export const TOWN: Settlement = {
  id: 1,
  ekatte: '57491',
  name: 'Поморие',
  nameLatin: 'Pomorie',
  kind: 'town',
  municipality: 'BGS17',
  latitude: 42.5,
  longitude: 27.6,
  status: 'existing',
};
export const VILLAGE: Settlement = {
  ...TOWN,
  id: 2,
  ekatte: '35691',
  name: 'Каменар',
  kind: 'village',
};
export const FORMER: PlaceName = {
  settlement: 1,
  name: 'Анхиало',
  language: 'bg',
  kind: 'former',
  until: 1934,
  source: 'wikidata',
};

export const OHRID: SettlementAbroad = {
  id: 10_000,
  wikidata: 'Q156982',
  name: 'Охрид',
  nameLatin: 'Ohrid',
  kind: 'town',
  area: 'Q2374389',
  latitude: 41.12,
  longitude: 20.8,
  status: 'existing',
};
export const OHRI: PlaceName = {
  ...{ settlement: 10_000, name: 'Ohri', language: 'tr', kind: 'foreign', source: 'wikidata' },
};

export const listOf = (...settlements: Settlement[]): Catalogue => ({
  validOn: '2025-12-31',
  regions: [{ code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' }],
  municipalities: [{ code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' }],
  settlements,
});

export const abroadOf = (...settlements: SettlementAbroad[]): CatalogueAbroad => ({
  validOn: '2026-12-25',
  lands: [{ id: 'makedoniya', name: 'Македония', nameLatin: 'Macedonia' }],
  areas: [{ id: 'Q2374389', country: 'MK', land: 'makedoniya', name: 'Охрид', nameLatin: 'Ohrid' }],
  settlements,
});

export const NOWHERE: CatalogueAbroad = {
  validOn: '2026-12-25',
  lands: [],
  areas: [],
  settlements: [],
};

/** Lists with these places in Bulgaria and with what the test says beside them. */
export const listsOf = (places: Catalogue, more: Partial<ListsOfPlaces> = {}): ListsOfPlaces => ({
  ...{ places, names: [], abroad: NOWHERE, namesAbroad: [] },
  ...more,
});
