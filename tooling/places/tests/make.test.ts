import { faultsOf, type Catalogue } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { makeCatalogue, type Ours } from '../src/make.ts';
import { readOfficial } from '../src/official.ts';
import { FORMER, SLUGS } from '../src/ours.ts';
import { alter, folderOf, smallWorld, type World } from './world.ts';

const NOTHING: Ours = { slugs: {}, corrections: {}, former: [] };

function make(change: (world: World) => void, before?: Catalogue, ours: Partial<Ours> = {}) {
  const world = smallWorld();
  change(world);
  return makeCatalogue(readOfficial(folderOf(world)), before, { ...NOTHING, ...ours });
}

const idsOf = ({ settlements }: Catalogue) => settlements.map(({ id, name }) => `${id} ${name}`);
const FIRST = ['1 Баня (Гара Баня)', '2 Свети Георги', '3 Поморие'];

const SELO = {
  Identifier: '00001',
  Name: 'Аврамово',
  NameLatin: 'Avramovo',
  Type: 'с.',
  MunCode: 'BGS17',
  RederencePeriodBegin: '2025-12-31',
  xcoord: 27.55,
  ycoord: 42.6,
};
const REGISTERED = { ekatte: '00001', t_v_m: 'с.', name: 'Аврамово', obshtina: 'BGS17' };

const leaves = (world: World, ekatte: string) => {
  world.settlements = world.settlements.filter(({ Identifier }) => Identifier !== ekatte);
  const { ek_atte: rows } = world.register;
  rows.splice(
    rows.findIndex((row) => row['ekatte'] === ekatte),
    1,
  );
};

const arrives = (world: World) => {
  world.settlements.push(SELO);
  world.register.ek_atte.push(REGISTERED);
};

describe('the catalogue', () => {
  it('gives every settlement a number of ours, in the order of the register', () => {
    const catalogue = make(() => undefined);
    expect(faultsOf(catalogue)).toEqual([]);
    expect(idsOf(catalogue)).toEqual(FIRST);
    expect(catalogue.settlements[0]).toMatchObject({ ekatte: '00014', status: 'existing' });
    expect(catalogue.regions).toEqual([
      { code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' },
    ]);
    expect(catalogue.municipalities).toEqual([
      { code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' },
    ]);
  });

  it('keeps the numbers, and gives a new settlement the next one', () => {
    const before = make(() => undefined);
    expect(make(() => undefined, before)).toEqual(before);
    expect(idsOf(make(arrives, before))).toEqual([...FIRST, '4 Аврамово']);
  });

  it('keeps the settlements that the state never had a code for', () => {
    const before = make(() => undefined);
    const huts = {
      id: 9,
      name: 'Кривини',
      nameLatin: 'Krivini',
      kind: 'huts',
      municipality: 'BGS17',
      latitude: 42.6,
      longitude: 27.6,
      status: 'abandoned',
    } as const;
    const withHuts = { ...before, settlements: [...before.settlements, huts] };
    expect(idsOf(make(arrives, withHuts))).toEqual([...FIRST, '9 Кривини', '10 Аврамово']);
  });

  it('takes our correction instead of a wrong name', () => {
    const corrections = { '57491': { nameLatin: 'Pomorié' } };
    const wrong = () => make(() => undefined, undefined, { corrections });
    expect(wrong).toThrow('Pomorié');
    const catalogue = make(
      (world) => {
        alter(world, '57491', { NameLatin: 'Pomоrie' });
      },
      undefined,
      { corrections: { '57491': { nameLatin: 'Pomorie' } } },
    );
    expect(catalogue.settlements[2]).toMatchObject({ nameLatin: 'Pomorie' });
  });

  it('asks what became of a settlement that left the register', () => {
    const before = make(() => undefined);
    const without = (world: World) => {
      leaves(world, '00031');
    };
    expect(() => make(without, before)).toThrow(
      'The files do not fit together:\n00031 Свети Георги left the register. Say what became of it',
    );
    const former = {
      ekatte: '00031',
      name: 'Свети Георги',
      nameLatin: 'Sveti Georgi',
      kind: 'monastery',
      municipality: 'BGS17',
      latitude: 42.57,
      longitude: 27.62,
    } as const;
    const { settlements } = make(without, before, {
      former: [{ ...former, status: 'merged', mergedInto: '57491' }],
    });
    expect(settlements[1]).toEqual({ ...former, id: 2, status: 'merged', mergedInto: 3 });

    const { settlements: flooded } = make(without, before, {
      former: [{ ...former, status: 'flooded' }],
    });
    expect(flooded[1]).toEqual({ ...former, id: 2, status: 'flooded' });
    const nowhere = [{ ...former, status: 'merged', mergedInto: '12345' }] as const;
    expect(() => make(without, before, { former: nowhere })).toThrow('do not fit together');
  });

  it.each<[string, (world: World) => void, string]>([
    [
      'the map has a settlement more',
      (world) => world.settlements.push(SELO),
      'Only the map has the settlement 00001 Аврамово, village in BGS17.',
    ],
    [
      'the register has a settlement more',
      (world) => world.register.ek_atte.push(REGISTERED),
      'Only the register has the settlement 00001 Аврамово, village in BGS17.',
    ],
    [
      'the register has a region more',
      (world) => world.register.ek_obl.push({ oblast: 'VAR' }),
      'Only the register has the region VAR.',
    ],
    [
      'the register has another municipality',
      (world) => world.register.ek_obst.splice(0, 1, { obshtina: 'BGS99' }),
      'Only the map has the municipality BGS17.\nOnly the register has the municipality BGS99.',
    ],
    [
      'a point lies in a neighbouring municipality',
      (world) => {
        alter(world, '57491', { xcoord: 27.71 });
      },
      '57491 Поморие lies outside BGS17.',
    ],
    [
      'a municipality has no borders',
      (world) => {
        alter(world, '57491', { MunCode: 'BGS18' });
      },
      '57491 Поморие lies outside BGS18.',
    ],
  ])('is refused if %s', (_, change, fault) => {
    expect(() => make(change)).toThrow(fault);
  });
});

describe('what we add', () => {
  it('has our own regions and the settlement that joined Pomorie', () => {
    const world = smallWorld();
    const catalogue = makeCatalogue(readOfficial(folderOf(world)), undefined);
    expect(catalogue.settlements[3]).toMatchObject({ name: 'Каменар', status: 'merged' });
    expect(catalogue.settlements[3]?.mergedInto).toBe(3);
    expect(FORMER).toHaveLength(1);
    expect(new Set(Object.values(SLUGS)).size).toBe(2);
  });
});
