import { describe, expect, it } from 'vitest';
import {
  COUNTRIES_ABROAD,
  faultsOfAbroad,
  IDS_ABROAD,
  namedAbroad,
  type AreaAbroad,
  type CatalogueAbroad,
  type Land,
  type SettlementAbroad,
} from './abroad.ts';
import { faultsOfNames, type PlaceName } from './names.ts';

const LAND: Land = { id: 'makedoniya', name: 'Македония', nameLatin: 'Macedonia' };
const AREA: AreaAbroad = {
  id: 'Q3556641',
  country: 'GR',
  land: 'makedoniya',
  name: 'Костур',
  nameLatin: 'Kostur',
};
const VILLAGE: SettlementAbroad = {
  id: 10_000,
  wikidata: 'Q6728474',
  name: 'Загоричани',
  nameLatin: 'Zagorichani',
  kind: 'village',
  area: 'Q3556641',
  latitude: 40.56,
  longitude: 21.44,
  status: 'existing',
};

const list = (changes: Partial<CatalogueAbroad> = {}): CatalogueAbroad => ({
  validOn: '2026-12-25',
  lands: [LAND],
  areas: [AREA],
  settlements: [VILLAGE],
  ...changes,
});
const ofVillage = (changes: Partial<SettlementAbroad>) =>
  faultsOfAbroad(list({ settlements: [{ ...VILLAGE, ...changes }] }));

describe('faultsOfAbroad', () => {
  it('finds none in a sound list', () => {
    expect(faultsOfAbroad(list())).toEqual([]);
    expect(ofVillage({ id: IDS_ABROAD.last, status: 'abandoned', kind: 'town' })).toEqual([]);
  });

  it.each<[Partial<SettlementAbroad>, string]>([
    [{ id: 9_999 }, 'Settlement 9999 has an id that is not between 10000 and 29999.'],
    [{ id: 30_000 }, 'Settlement 30000 has an id that is not between 10000 and 29999.'],
    [{ id: 10_000.5 }, 'Settlement 10000.5 has an id that is not between 10000 and 29999.'],
    [{ wikidata: '6728474' }, 'Settlement 10000 has a number that is not of Wikidata.'],
    [{ area: 'Q1' }, 'Settlement 10000 is in no area.'],
    [{ name: 'Zagorichani' }, 'Settlement 10000 has the name "Zagorichani".'],
    [{ nameLatin: 'Загоричани' }, 'Settlement 10000 has the Latin name "Загоричани".'],
    [{ latitude: 39.5 }, 'Settlement 10000 lies too far away.'],
    [{ latitude: 48.7 }, 'Settlement 10000 lies too far away.'],
    [{ longitude: 19.5 }, 'Settlement 10000 lies too far away.'],
    [{ longitude: 30.8 }, 'Settlement 10000 lies too far away.'],
  ])('finds the fault in a settlement with %j', (changes, fault) => {
    expect(ofVillage(changes)).toEqual([fault]);
  });

  it.each<[Partial<AreaAbroad>, string]>([
    [{ id: 'Q03' }, 'Area Q03 has an id that is not of Wikidata.'],
    [{ country: 'BG' as 'GR' }, 'Area Q3556641 is in the country "BG".'],
    [{ land: 'trakiya' }, 'Area Q3556641 is in no land.'],
    [{ name: 'Kostur' }, 'Area Q3556641 has the name "Kostur".'],
    [{ nameLatin: '' }, 'Area Q3556641 has the Latin name "".'],
  ])('finds the fault in an area with %j', (changes, fault) => {
    const areas = [{ ...AREA, ...changes }];
    expect(faultsOfAbroad(list({ areas, settlements: [] }))).toEqual([fault]);
  });

  it.each<[Partial<Land>, string]>([
    [{ id: 'Makedoniya' }, 'Land Makedoniya has an id that is no address.'],
    [{ name: '' }, 'Land makedoniya has the name "".'],
    [{ nameLatin: 'Македония' }, 'Land makedoniya has the Latin name "Македония".'],
  ])('finds the fault in a land with %j', (changes, fault) => {
    const lands = [{ ...LAND, ...changes }];
    expect(faultsOfAbroad(list({ lands, areas: [], settlements: [] }))).toEqual([fault]);
  });

  it('refuses everything that is there twice', () => {
    const twice = list({
      lands: [LAND, LAND],
      areas: [AREA, AREA],
      settlements: [VILLAGE, VILLAGE, { ...VILLAGE, id: 10_001 }],
    });
    expect(faultsOfAbroad(twice)).toEqual([
      'Land makedoniya is there twice.',
      'Area Q3556641 is there twice.',
      'Address makedoniya/kostur is there twice.',
      'Settlement 10000 is there twice.',
      'Wikidata Q6728474 is there twice.',
      'Wikidata Q6728474 is there twice.',
    ]);
  });
});

describe('namedAbroad', () => {
  const name: PlaceName = {
    settlement: 10_000,
    name: 'Βασιλειάδα',
    language: 'el',
    kind: 'present',
    source: 'wikidata',
  };
  const faultsWith = (...changes: Partial<PlaceName>[]) =>
    faultsOfNames(
      changes.map((change) => ({ ...name, ...change })),
      namedAbroad(list()),
    );

  it('says in which language the state writes', () => {
    expect(namedAbroad(list())).toEqual({
      validOn: '2026-12-25',
      settlements: [{ id: 10_000, name: 'Загоричани', language: 'el' }],
    });
    expect(namedAbroad(list({ areas: [] })).settlements).toEqual([]);
    expect(COUNTRIES_ABROAD.MD).toBe('ro');
  });

  it('allows names in that language, in Bulgarian and in others', () => {
    expect(
      faultsWith(
        {},
        { name: 'Ζαγορίτσανη', kind: 'former', until: 1927 },
        { name: 'Загорич', language: 'bg', kind: 'local' },
        { name: 'Zagoriçan', language: 'tr', kind: 'foreign' },
      ),
    ).toEqual([]);
  });

  it.each<[Partial<PlaceName>, string]>([
    [{ kind: 'foreign' }, '"Βασιλειάδα" of settlement 10000 is not foreign.'],
    [
      { name: 'Загорич', language: 'bg' },
      '"Загорич" of settlement 10000 is not what the state writes.',
    ],
    [
      { name: 'Загорич', language: 'bg', kind: 'foreign' },
      '"Загорич" of settlement 10000 is not foreign.',
    ],
    [
      { name: 'Zagoriçan', language: 'tr' },
      '"Zagoriçan" of settlement 10000 is not what the state writes.',
    ],
    [
      { name: 'Zagoriçan', language: 'tr', kind: 'former' },
      '"Zagoriçan" of settlement 10000 is foreign.',
    ],
  ])('finds the fault in %j', (changes, fault) => {
    expect(faultsWith(changes)).toEqual([fault]);
  });

  it('knows one present name of a settlement', () => {
    expect(faultsWith({}, { name: 'Ζαγορίτσανη' })).toEqual([
      'Present name of settlement 10000 is there twice.',
    ]);
  });
});
