import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { kindOf, readOfficial } from '../src/official.ts';
import { alter, folderOf, smallWorld, writeMap } from './world.ts';

describe('the official files', () => {
  it('are read into regions, municipalities and settlements', () => {
    const official = readOfficial(folderOf(smallWorld()));
    expect(official).toMatchObject({
      validOn: '2025-12-31',
      regions: [{ code: 'BGS', name: 'Бургас', nameLatin: 'Burgas' }],
      municipalities: [{ code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' }],
      register: { regions: ['BGS'], municipalities: ['BGS17'] },
    });
    expect(official.municipalities[0]?.borders).toHaveLength(1);
    // In the order of their codes, and with the point to about a metre.
    expect(official.settlements.map(({ ekatte }) => ekatte)).toEqual(['00014', '00031', '57491']);
    expect(official.settlements[2]).toEqual({
      ekatte: '57491',
      name: 'Поморие',
      nameLatin: 'Pomorie',
      kind: 'town',
      municipality: 'BGS17',
      latitude: 42.56,
      longitude: 27.64,
    });
    expect(official.register.settlements[2]).toEqual({
      ekatte: '00031',
      name: 'Свети Георги',
      kind: 'monastery',
      municipality: 'BGS17',
    });
  });

  it('are refused if one is missing, or there twice', () => {
    const folder = folderOf(smallWorld());
    writeFileSync(path.join(folder, 'SU_BG_NSI_NM_2024_1.gpkg'), '');
    expect(() => readOfficial(folder)).toThrow('should have one file like ^SU_BG_NSI_NM_');
    rmSync(path.join(folder, 'SU_BG_NSI_NM_2024_1.gpkg'));
    rmSync(path.join(folder, 'ek_obst.json'));
    expect(() => readOfficial(folder)).toThrow('should have one file like ^ek_obst');
  });

  it('are refused if the points are of several days, or of none', () => {
    const world = smallWorld();
    alter(world, '00014', { RederencePeriodBegin: '2024-12-31' });
    expect(() => readOfficial(folderOf(world))).toThrow('The points are not of one day.');
    expect(() => readOfficial(folderOf({ ...world, settlements: [] }))).toThrow('not of one day');
  });

  it.each([[[]], [['places', 'more']]])('are refused with the tables %j', (tables) => {
    const folder = folderOf(smallWorld());
    const file = path.join(folder, 'SU_BG_NSI_NM_2025_1.gpkg');
    rmSync(file);
    writeMap(file, smallWorld().settlements, tables);
    expect(() => readOfficial(folder)).toThrow('NM_2025_1.gpkg should have one table.');
  });

  it('may not bring a kind that nobody here knows', () => {
    expect(kindOf('с.')).toBe('village');
    expect(() => kindOf('к.к.')).toThrow('"к.к." is not a kind of settlement known here.');
  });
});
