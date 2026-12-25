import { describe, expect, it } from 'vitest';
import type { Catalogue } from './catalogue.ts';
import { faultsOfNames, isNameIn, type PlaceName } from './names.ts';

const CATALOGUE: Catalogue = {
  validOn: '2025-12-31',
  regions: [{ code: 'BLG', name: 'Благоевград', nameLatin: 'Blagoevgrad', slug: 'blagoevgrad' }],
  municipalities: [{ code: 'BLG03', name: 'Благоевград', nameLatin: 'Blagoevgrad' }],
  settlements: [
    {
      id: 7,
      ekatte: '04279',
      name: 'Благоевград',
      nameLatin: 'Blagoevgrad',
      kind: 'town',
      municipality: 'BLG03',
      latitude: 42.02,
      longitude: 23.1,
      status: 'existing',
    },
  ],
};

const FORMER: PlaceName = {
  settlement: 7,
  name: 'Горна Джумая',
  language: 'bg',
  kind: 'former',
  until: 1950,
  source: 'wikidata',
};
const TURKISH: PlaceName = {
  settlement: 7,
  name: 'Yukarı Cuma',
  language: 'tr',
  kind: 'foreign',
  source: 'wikidata',
};

const faultsWith = (changes: Partial<PlaceName>, name = FORMER) =>
  faultsOfNames([{ ...name, ...changes }], CATALOGUE);

describe('faultsOfNames', () => {
  it('finds none in a sound list', () => {
    expect(faultsOfNames([FORMER, TURKISH], CATALOGUE)).toEqual([]);
  });

  it('accepts a spelling in any language', () => {
    expect(faultsWith({ kind: 'spelling' })).toEqual([]);
    expect(faultsWith({ kind: 'spelling' }, TURKISH)).toEqual([]);
    expect(faultsWith({ kind: 'local' })).toEqual([]);
  });

  it.each<[Partial<PlaceName>, string]>([
    [{ settlement: 8 }, 'belongs to no settlement'],
    [{ name: 'Gorna Dzhumaya' }, 'is no name in the language "bg"'],
    [{ name: 'Благоевград' }, 'is the present name'],
    [{ kind: 'foreign' }, 'is not foreign'],
    [{ until: 2026 }, 'has a year that cannot be'],
    [{ until: 1949.5 }, 'has a year that cannot be'],
    [{ since: 1877 }, 'has a year that cannot be'],
    [{ since: 1951 }, 'ended before it began'],
  ])('finds the fault in %j', (changes, fault) => {
    const { name = FORMER.name, settlement = 7 } = changes;
    expect(faultsWith(changes)).toEqual([`"${name}" of settlement ${settlement} ${fault}.`]);
  });

  it('accepts the first and the last possible year, and one year alone', () => {
    expect(faultsWith({ since: 1878, until: 1878 })).toEqual([]);
    expect(faultsWith({ since: 2025, until: 2025 })).toEqual([]);
    const { settlement, name, language, kind, source } = FORMER;
    const open = { settlement, name, language, kind, source, since: 1912 };
    expect(faultsOfNames([open], CATALOGUE)).toEqual([]);
  });

  it.each(['former', 'local'] as const)('refuses a %s name in another language', (kind) => {
    expect(faultsWith({ kind }, TURKISH)).toEqual(['"Yukarı Cuma" of settlement 7 is foreign.']);
  });

  it('has the present name of a place in Bulgaria from the register', () => {
    expect(faultsWith({ kind: 'present' })).toEqual([
      '"Горна Джумая" of settlement 7 is not what the state writes.',
    ]);
  });

  it('allows the present name in the letters of another language', () => {
    expect(faultsWith({ name: 'Благоевград', language: 'el' })).not.toContain(
      '"Благоевград" of settlement 7 is the present name.',
    );
  });

  it('refuses a name that no search would find', () => {
    expect(faultsWith({ name: 'Ь' })).toContain('"Ь" of settlement 7 has no sound.');
  });

  it('refuses the same name twice in one language', () => {
    const inRomanian = { ...TURKISH, name: 'Cuma' };
    expect(faultsOfNames([FORMER, { ...FORMER, kind: 'spelling' }], CATALOGUE)).toHaveLength(1);
    expect(faultsOfNames([inRomanian, { ...inRomanian, language: 'ro' }], CATALOGUE)).toEqual([]);
  });
});

describe('isNameIn', () => {
  it.each([
    ['bg', 'Горна Оряховица'],
    ['bg', 'Генерал-Кантарджиево'],
    ['tr', 'İslimye'],
    ['tr', 'Çırpan'],
    ['el', 'Φιλιππούπολη'],
    ['ro', 'Șumla'],
    ['mk', 'Ѓавато'],
    ['mk', '’Рлевци'],
    ['mk', 'Б’с'],
    ['sr', 'Горња Невља'],
    ['uk', 'Нові Трояни'],
    ['uk', 'Дем’янівка'],
    ['sq', 'Çerjan'],
  ] as const)('knows the letters of %s: %s', (language, name) => {
    expect(isNameIn(language, name)).toBe(true);
  });

  it.each([
    ['bg', 'горна Оряховица'],
    ['bg', 'Горна  Оряховица'],
    ['bg', 'Горна Оряховица '],
    ['bg', ' Горна'],
    ['bg', 'Пловдив (Филибе)'],
    ['bg', 'Филибе, Пловдив'],
    ['bg', 'Filibe'],
    ['tr', 'Φιλιππούπολη'],
    ['tr', 'Șumla'],
    ['el', 'Plovdiv'],
    ['ro', 'Şumnu'],
    ['mk', 'Гявато'],
    ['mk', 'Звойница'],
    ['sr', 'Ѓавато'],
    ['uk', 'Кърнички'],
    ['sq', 'Šar'],
    ['bg', ''],
  ] as const)('refuses in %s: "%s"', (language, name) => {
    expect(isNameIn(language, name)).toBe(false);
  });
});
