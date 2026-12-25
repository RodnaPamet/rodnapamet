import type { AreaAbroad, SettlementAbroad } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import type { AnswerAboutPlace } from '../src/abroad/answers.ts';
import { LANDS, readAreas } from '../src/abroad/areas.ts';
import { changesAbroad, textOfAbroad } from '../src/abroad/file.ts';
import { makeAbroad, type OurList } from '../src/abroad/make.ts';

const AREAS = readAreas(`
GR makedoniya
Q3556641+Q180388 Костур
Q210221 Лерин

RO banat
Q187925 Караш-Северин
`);
const OURS: OurList = {
  lands: LANDS,
  areas: AREAS,
  ...{ leftOut: {}, names: {}, kinds: {}, points: {}, mistakes: {}, moreNames: {} },
};
const place = (
  wikidata: string,
  title: string,
  changes: Partial<AnswerAboutPlace> = {},
): AnswerAboutPlace => ({
  ...{ wikidata, title, latitude: 40.56, longitude: 21.44, kinds: ['Q532'], units: ['Q180388'] },
  ...changes,
});
const make = (
  places: readonly AnswerAboutPlace[],
  ours: Partial<OurList> = {},
  before: readonly SettlementAbroad[] = [],
) => makeAbroad({ askedOn: '2026-12-25', places }, { ...OURS, ...ours }, before);
const namesOf = ({ catalogue }: ReturnType<typeof make>) =>
  catalogue.settlements.map(({ id, name }) => `${id} ${name}`);

const VILLAGE: SettlementAbroad = {
  ...{ id: 10_004, wikidata: 'Q9', name: 'Дъмбени', nameLatin: 'Dambeni', kind: 'village' },
  ...{ area: 'Q3556641', latitude: 40.6, longitude: 21.3, status: 'existing' },
};

describe('makeAbroad', () => {
  it('makes a place of our list from an answer', () => {
    const { catalogue, kept } = make([place('Q1', 'Лерин (дем Лерин)', { units: ['Q210221'] })]);
    expect(kept).toEqual([]);
    expect(catalogue).toEqual({
      validOn: '2026-12-25',
      lands: LANDS,
      areas: [
        {
          ...{ id: 'Q210221', country: 'GR', land: 'makedoniya', name: 'Лерин' },
          nameLatin: 'Lerin',
        } satisfies AreaAbroad,
      ],
      settlements: [
        {
          ...{ id: 10_000, wikidata: 'Q1', name: 'Лерин', nameLatin: 'Lerin', kind: 'village' },
          ...{ area: 'Q210221', latitude: 40.56, longitude: 21.44, status: 'existing' },
        },
      ],
    });
  });

  it('numbers new places by area and name', () => {
    const made = make([
      place('Q1', 'Решица', { units: ['Q187925'] }),
      place('Q2', 'Нестрам'),
      place('Q3', 'Баница', { units: ['Q210221'] }),
      place('Q4', 'Загоричани'),
    ]);
    expect(namesOf(made)).toEqual([
      ...['10000 Загоричани', '10001 Нестрам', '10002 Баница', '10003 Решица'],
    ]);
  });

  it('gives a place of two areas to the one that we wrote first', () => {
    const made = make([place('Q1', 'Клисура', { units: ['Q210221', 'Q180388'] })]);
    expect(made.catalogue.settlements[0]?.area).toBe('Q3556641');
  });

  it('leaves out what is no settlement, lies elsewhere, or is on our list of others', () => {
    const made = make(
      [
        place('Q1', 'Свети Никола', { kinds: ['Q44613'] }),
        place('Q2', 'Букурещ', { units: ['Q19660'] }),
        place('Q3', 'Сестос'),
      ],
      { leftOut: { Q3: 'an ancient town' } },
    );
    expect(made.catalogue).toMatchObject({ areas: [], settlements: [] });
  });

  it('believes us more than the source', () => {
    const made = make([place('Q1', '23 август')], {
      names: { Q1: 'Татладжак' },
      kinds: { Q1: 'town' },
      points: { Q1: [44, 28.5] },
    });
    expect(made.catalogue.settlements).toMatchObject([
      { name: 'Татладжак', nameLatin: 'Tatladzhak', kind: 'town', latitude: 44, longitude: 28.5 },
    ]);
  });

  it('takes in a town that shares its entry with the district, if we say so', () => {
    const district = place('Q1', 'Виза (град)', { kinds: ['Q1147395'] });
    expect(make([district]).catalogue.settlements).toEqual([]);
    expect(make([district], { kinds: { Q1: 'town' } }).catalogue.settlements).toMatchObject([
      { name: 'Виза', kind: 'town', status: 'existing' },
    ]);
  });

  it('keeps one of two entries for one place: the town, or the older entry', () => {
    const near = { latitude: 40.57 };
    const made = make([
      ...[place('Q20', 'Винга'), place('Q3', 'Винга', near)],
      ...[place('Q4', 'Чаково'), place('Q50', 'Чаково', { ...near, kinds: ['Q3957'] })],
      ...[place('Q6', 'Крушево'), place('Q7', 'Крушево', { latitude: 41 })],
    ]);
    expect(made.catalogue.settlements.map(({ wikidata }) => wikidata)).toEqual([
      ...['Q3', 'Q6', 'Q7', 'Q50'],
    ]);
  });

  it('leaves a place its id, and gives new ones only numbers that nobody has had', () => {
    const made = make([place('Q1', 'Апоскеп'), place('Q9', 'Дъмбени')], {}, [VILLAGE]);
    expect(namesOf(made)).toEqual(['10004 Дъмбени', '10005 Апоскеп']);
    expect(made.catalogue.settlements[0]?.latitude).toBe(40.56);
    expect(made.kept).toEqual([]);
  });

  it('keeps a place that the source no longer has', () => {
    const made = make([place('Q1', 'Апоскеп')], {}, [VILLAGE]);
    expect(made.catalogue.settlements).toMatchObject([VILLAGE, { id: 10_005, name: 'Апоскеп' }]);
    expect(made.kept).toEqual([VILLAGE]);
  });
});

describe('the file and its changes', () => {
  it('has one item on each line', () => {
    const { catalogue } = make([place('Q1', 'Апоскеп'), place('Q9', 'Дъмбени')]);
    const text = textOfAbroad(catalogue);
    expect(JSON.parse(text)).toMatchObject(catalogue);
    expect(text.split('\n').filter((line) => line.includes('"wikidata":'))).toHaveLength(2);
    expect(text).toContain('Wikidata, www.wikidata.org, CC0 1.0');
  });

  it('says what a person has to look at', () => {
    const before = make([], {}, [VILLAGE]).catalogue;
    const made = make([place('Q1', 'Апоскеп')], {}, [VILLAGE]);
    const said = changesAbroad({ ...before, validOn: '2026-01-01' }, made, [
      {
        settlement: 10_005,
        name: 'Ασπροκκλησιά',
        language: 'el',
        kind: 'present',
        source: 'wikidata',
      },
    ]).split('\n');
    expect(said).toEqual([
      'Asked on 2026-12-25 (before: 2026-01-01).',
      'Lands: 7 (0 new, 0 changed, 0 gone)',
      'Areas: 1 (0 new, 0 changed, 0 gone)',
      'Settlements: 2 (1 new, 0 changed, 0 gone)',
      '  + 10005 Апоскеп',
      'By land: makedoniya 2',
      'By kind: existing village 2',
      'Kept, although the source no longer has them: 1, 10004 Дъмбени',
      'Without the name that their state uses: 1, 10004 Дъмбени',
    ]);
    expect(changesAbroad(undefined, made, [])).toMatch(/^Asked on 2026-12-25\.\nLands: 7 \(7 new/u);
  });
});
