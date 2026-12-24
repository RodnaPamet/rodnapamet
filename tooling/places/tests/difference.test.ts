import type { Catalogue, Settlement } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { differenceOf } from '../src/difference.ts';
import { textOf } from '../src/file.ts';

const TOWN: Settlement = {
  id: 1,
  ekatte: '57491',
  name: 'Поморие',
  nameLatin: 'Pomorie',
  kind: 'town',
  municipality: 'BGS17',
  latitude: 42.56,
  longitude: 27.64,
  status: 'existing',
};
const VILLAGE: Settlement = { ...TOWN, id: 2, ekatte: '35691', name: 'Каменар', kind: 'village' };

const BEFORE: Catalogue = {
  validOn: '2024-12-31',
  regions: [
    { code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' },
    { code: 'VAR', name: 'Варна', nameLatin: 'Varna', slug: 'varna' },
  ],
  municipalities: [{ code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' }],
  settlements: [TOWN, VILLAGE],
};

describe('the difference', () => {
  it('names what is new, changed and gone', () => {
    const after: Catalogue = {
      ...BEFORE,
      validOn: '2025-12-31',
      municipalities: [{ code: 'BGS18', name: 'Руен', nameLatin: 'Ruen' }],
      settlements: [TOWN, { ...VILLAGE, status: 'merged', mergedInto: 1 }],
    };
    expect(differenceOf(BEFORE, after)).toBe(
      [
        'Valid on 2025-12-31 (before: 2024-12-31).',
        'Regions: 2 (0 new, 0 changed, 0 gone)',
        'Municipalities: 1 (1 new, 0 changed, 1 gone)',
        '  - BGS17 Поморие',
        '  + BGS18 Руен',
        'Settlements: 2 (0 new, 1 changed, 0 gone)',
        '  ~ 2 Каменар: status existing → merged, mergedInto none → 1',
        'Existing settlements: 1 (town 1)',
        'Former settlements: 1',
        'By region: Бургас 1, Варна 0',
      ].join('\n'),
    );
  });

  it('says when a value is gone', () => {
    const { ekatte, ...without } = VILLAGE;
    const after = { ...BEFORE, settlements: [TOWN, without] };
    expect(ekatte).toBe('35691');
    expect(differenceOf(BEFORE, after)).toContain('  ~ 2 Каменар: ekatte 35691 → none\n');
  });

  it('shortens long lists, as the first one is', () => {
    const settlements = Array.from({ length: 42 }, (_, at) => ({ ...VILLAGE, id: at + 1 }));
    const lines = differenceOf(undefined, { ...BEFORE, settlements }).split('\n');
    expect(lines[0]).toBe('Valid on 2024-12-31.');
    expect(lines).toContain('Settlements: 42 (42 new, 0 changed, 0 gone)');
    expect(lines).toContain('  + 40 Каменар');
    expect(lines).toContain('  … and 2 more');
    expect(lines).not.toContain('  + 41 Каменар');
  });
});

describe('the file', () => {
  it('has a line for each place, and names the source', () => {
    const text = textOf(BEFORE);
    expect(JSON.parse(text)).toEqual({
      source: 'Национален статистически институт (НСИ), www.nsi.bg',
      ...BEFORE,
    });
    expect(text.split('\n').filter((line) => line.includes('"ekatte"'))).toHaveLength(2);
    expect(text.endsWith('}\n')).toBe(true);
  });
});
