import { describe, expect, it } from 'vitest';
import { faultsOf, regionOf, type Catalogue, type Settlement } from './catalogue.ts';

const REGION = { code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' };
const MUNICIPALITY = { code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' };
const TOWN: Settlement = {
  id: 1,
  ekatte: '57491',
  name: 'Поморие',
  nameLatin: 'Pomorie',
  kind: 'town',
  municipality: 'BGS17',
  latitude: 42.55,
  longitude: 27.64,
  status: 'existing',
};
const VILLAGE: Settlement = {
  ...TOWN,
  id: 2,
  ekatte: '35691',
  name: 'Каменар',
  nameLatin: 'Kamenar',
  kind: 'village',
};

const catalogue = (changes: Partial<Catalogue> = {}): Catalogue => ({
  validOn: '2025-12-31',
  regions: [REGION],
  municipalities: [MUNICIPALITY],
  settlements: [TOWN, VILLAGE],
  ...changes,
});

const ofTown = (changes: Partial<Settlement>) =>
  faultsOf(catalogue({ settlements: [{ ...TOWN, ...changes }] }));

describe('faultsOf', () => {
  it('finds none in a sound catalogue', () => {
    expect(faultsOf(catalogue())).toEqual([]);
  });

  it.each(['Бов (Гара Бов)', 'Генерал-Кантарджиево', 'Горно Село', 'Ал', 'Добрич-селска'])(
    'accepts the name %s',
    (name) => {
      expect(ofTown({ name })).toEqual([]);
    },
  );

  it.each(['Bov (Gara Bov)', 'General-Kantardzhievo', 'Al'])(
    'accepts the Latin name %s',
    (nameLatin) => {
      expect(ofTown({ nameLatin })).toEqual([]);
    },
  );

  it.each(['', 'Пoморие', ' Поморие', 'Поморие ', 'Ново  село', 'поморие', 'Поморие 2', 'Ново-'])(
    'refuses the name "%s"',
    (name) => {
      expect(ofTown({ name })).toEqual([`Settlement 1 has the name "${name}".`]);
    },
  );

  it.each(['', 'Markovо', ' Pomorie', 'Pomorie ', 'pomorie', 'Pomorie 2', 'Novo  selo'])(
    'refuses the Latin name "%s"',
    (nameLatin) => {
      expect(ofTown({ nameLatin })).toEqual([`Settlement 1 has the Latin name "${nameLatin}".`]);
    },
  );

  it.each([
    ['nothing', undefined, []],
    ['four digits', '5749', ['Settlement 1 has an EKATTE that is not five digits.']],
    ['six digits', '574910', ['Settlement 1 has an EKATTE that is not five digits.']],
    ['a letter', '5749а', ['Settlement 1 has an EKATTE that is not five digits.']],
  ])('looks at an EKATTE of %s', (_, ekatte, faults) => {
    const { ekatte: given, ...without } = TOWN;
    expect(given).toBeDefined();
    const settlements = [ekatte === undefined ? without : { ...TOWN, ekatte }];
    expect(faultsOf(catalogue({ settlements }))).toEqual(faults);
  });

  it.each([0, -1, 1.5, 10_000])('refuses the id %d', (id) => {
    expect(ofTown({ id })).toEqual([`Settlement ${id} has an id that is not between 1 and 9999.`]);
  });

  it('accepts the last id of the list', () => {
    expect(ofTown({ id: 9_999 })).toEqual([]);
  });

  it('accepts several settlements without an EKATTE', () => {
    const settlements = [TOWN, VILLAGE].map(({ ekatte, ...without }) => {
      expect(ekatte).toBeDefined();
      return without;
    });
    expect(faultsOf(catalogue({ settlements }))).toEqual([]);
  });

  it.each([
    [41.2, 27],
    [44.3, 27],
    [42, 22.3],
    [42, 28.7],
    [27.64, 42.55],
  ])('refuses the point %d, %d', (latitude, longitude) => {
    expect(ofTown({ latitude, longitude })).toEqual(['Settlement 1 lies outside Bulgaria.']);
  });

  it('refuses a settlement of no municipality', () => {
    expect(ofTown({ municipality: 'BGS18' })).toEqual(['Settlement 1 is in no municipality.']);
  });

  it('wants to know where a merged settlement belongs', () => {
    const lost = ['Settlement 2 does not say where it belongs now.'];
    const settlements = (changes: Partial<Settlement>, town: Partial<Settlement> = {}) =>
      faultsOf(
        catalogue({
          settlements: [
            { ...TOWN, ...town },
            { ...VILLAGE, ...changes },
          ],
        }),
      );
    expect(settlements({ status: 'merged', mergedInto: 1 })).toEqual([]);
    expect(settlements({ status: 'merged' })).toEqual(lost);
    expect(settlements({ status: 'merged', mergedInto: 3 })).toEqual(lost);
    expect(settlements({ status: 'merged', mergedInto: 1 }, { status: 'flooded' })).toEqual(lost);
    expect(settlements({ mergedInto: 1 })).toEqual(lost);
    expect(settlements({ status: 'abandoned' })).toEqual([]);
  });

  it('names what is there twice', () => {
    expect(
      faultsOf(
        catalogue({
          regions: [REGION, REGION],
          municipalities: [MUNICIPALITY, MUNICIPALITY],
          settlements: [TOWN, TOWN],
        }),
      ),
    ).toEqual([
      'Region BGS is there twice.',
      'Address burgas is there twice.',
      'Municipality BGS17 is there twice.',
      'Address BGS/pomorie is there twice.',
      'Settlement 1 is there twice.',
      'EKATTE 57491 is there twice.',
    ]);
  });

  it.each([
    [{ code: 'BG' }, 'has a code that is not three letters'],
    [{ code: 'BGS1' }, 'has a code that is not three letters'],
    [{ code: 'xBGS' }, 'has a code that is not three letters'],
    [{ slug: 'Burgas' }, 'has the address "Burgas"'],
    [{ slug: 'burgas-' }, 'has the address "burgas-"'],
    [{ slug: '' }, 'has the address ""'],
    [{ name: 'Burgas' }, 'has the name "Burgas"'],
    [{ nameLatin: 'Бургас' }, 'has the Latin name "Бургас"'],
  ])('refuses a region with %o', (changes, fault) => {
    const region = { ...REGION, ...changes };
    const regions = [region, ...('code' in changes ? [{ ...REGION, slug: 'stara-zagora' }] : [])];
    expect(faultsOf(catalogue({ regions }))).toEqual([`Region ${region.code} ${fault}.`]);
  });

  it.each([
    [{ code: 'BGS1' }, 'has a code that is not three letters and two digits'],
    [{ code: 'BGS170' }, 'has a code that is not three letters and two digits'],
    [{ code: 'BGSBGS17' }, 'has a code that is not three letters and two digits'],
    [{ code: 'VAR17' }, 'is in no region'],
    [{ name: 'Pomorie' }, 'has the name "Pomorie"'],
    [{ nameLatin: 'Поморие' }, 'has the Latin name "Поморие"'],
  ])('refuses a municipality with %o', (changes, fault) => {
    const municipality = { ...MUNICIPALITY, ...changes };
    // That of the settlements, when the changed one has another code.
    const other = { ...MUNICIPALITY, name: 'Несебър', nameLatin: 'Nesebar' };
    const municipalities = [municipality, ...('code' in changes ? [other] : [])];
    expect(faultsOf(catalogue({ municipalities }))).toEqual([
      `Municipality ${municipality.code} ${fault}.`,
    ]);
  });
});

it('reads the region of a municipality from its code', () => {
  expect(regionOf('BGS17')).toBe('BGS');
});
