import type { NameLanguage } from '../orthography/sound.ts';
import type { SettlementKind, SettlementStatus } from './catalogue.ts';
import { inAddress } from './address.ts';
import { about, inBothAlphabets, repeated } from './faults.ts';
import type { Point } from './near.ts';

/**
 * The countries beyond the border where Bulgarian families come from, and the language in which each
 * of them writes the names of its places.
 */
export const COUNTRIES_ABROAD = {
  AL: 'sq',
  GR: 'el',
  MD: 'ro',
  MK: 'mk',
  RO: 'ro',
  RS: 'sr',
  TR: 'tr',
  UA: 'uk',
} as const satisfies Record<string, NameLanguage>;
export type CountryAbroad = keyof typeof COUNTRIES_ABROAD;

/** A land as families call it: Македония, Беломорска Тракия, Бесарабия. States divide it today. */
export interface Land {
  /** Its name in addresses, in small Latin letters. */
  readonly id: string;
  readonly name: string;
  readonly nameLatin: string;
}

/** A municipality or district of today in one of the lands. */
export interface AreaAbroad {
  /** Its number in Wikidata, because each of these countries counts in its own way. */
  readonly id: string;
  readonly country: CountryAbroad;
  /** The id of the land. */
  readonly land: string;
  readonly name: string;
  readonly nameLatin: string;
}

export interface SettlementAbroad {
  /** Ours, as in Bulgaria. */
  readonly id: number;
  readonly wikidata: string;
  /** What Bulgarians call it. The name that its state uses is in the list of names. */
  readonly name: string;
  readonly nameLatin: string;
  /** A quarter is a village that a town has grown around. */
  readonly kind: Extract<SettlementKind, 'town' | 'village' | 'quarter'>;
  /** The id of the area in which it lies. */
  readonly area: string;
  readonly latitude: number;
  readonly longitude: number;
  /** Abandoned also means that it no longer counts as a settlement of its own. */
  readonly status: Extract<SettlementStatus, 'existing' | 'abandoned'>;
}

/** Places beyond today's borders that matter to Bulgarian families. */
export interface CatalogueAbroad {
  /** The day on which the source looked like this. */
  readonly validOn: string;
  readonly lands: readonly Land[];
  readonly areas: readonly AreaAbroad[];
  readonly settlements: readonly SettlementAbroad[];
}

/** The numbers of this list. Those before belong to Bulgaria, those after to places that members add. */
export const IDS_ABROAD = { first: 10_000, last: 29_999 } as const;

/** A little wider than all the lands together. */
const AROUND = { south: 39.5, north: 48.7, west: 19.5, east: 30.8 };

const WIKIDATA = /^Q[1-9]\d*$/u;

/** What is wrong with the list, one sentence for each fault. */
export function faultsOfAbroad({ lands, areas, settlements }: CatalogueAbroad): string[] {
  const landIds = new Set(lands.map(({ id }) => id));
  const areaIds = new Set(areas.map(({ id }) => id));
  const { first, last } = IDS_ABROAD;
  return [
    ...repeated('Land', lands, ({ id }) => id),
    ...repeated('Area', areas, ({ id }) => id),
    ...repeated('Address', areas, ({ land, nameLatin }) => `${land}/${inAddress(nameLatin)}`),
    ...repeated('Settlement', settlements, ({ id }) => String(id)),
    ...repeated('Wikidata', settlements, ({ wikidata }) => wikidata),
    ...lands.flatMap(({ id, name, nameLatin }) =>
      about(`Land ${id}`, [
        [/^[a-z]+(?:-[a-z]+)*$/u.test(id), 'has an id that is no address'],
        ...inBothAlphabets(name, nameLatin),
      ]),
    ),
    ...areas.flatMap(({ id, country, land, name, nameLatin }) =>
      about(`Area ${id}`, [
        [WIKIDATA.test(id), 'has an id that is not of Wikidata'],
        [Object.hasOwn(COUNTRIES_ABROAD, country), `is in the country "${country}"`],
        [landIds.has(land), 'is in no land'],
        ...inBothAlphabets(name, nameLatin),
      ]),
    ),
    ...settlements.flatMap(({ id, wikidata, name, nameLatin, area, ...place }) =>
      about(`Settlement ${id}`, [
        [
          Number.isInteger(id) && id >= first && id <= last,
          `has an id that is not between ${first} and ${last}`,
        ],
        [WIKIDATA.test(wikidata), 'has a number that is not of Wikidata'],
        [areaIds.has(area), 'is in no area'],
        [isAround(place), 'lies too far away'],
        ...inBothAlphabets(name, nameLatin),
      ]),
    ),
  ];
}

/** Whether a point is where Bulgarians have lived, so that it can be a place of ours at all. */
export function isAround({ latitude, longitude }: Point): boolean {
  const { south, north, west, east } = AROUND;
  return latitude > south && latitude < north && longitude > west && longitude < east;
}

/** The settlements as the list of names wants them, each with the language of its state. */
export function namedAbroad({ validOn, areas, settlements }: CatalogueAbroad) {
  const countries = new Map(areas.map(({ id, country }) => [id, country]));
  return {
    validOn,
    settlements: settlements.flatMap(({ id, name, area }) => {
      const country = countries.get(area);
      return country ? [{ id, name, language: COUNTRIES_ABROAD[country] }] : [];
    }),
  };
}
