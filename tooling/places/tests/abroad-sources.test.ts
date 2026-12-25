import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readAnswers, writeQuestions } from '../src/abroad/answers.ts';
import { AREAS, LANDS, readAreas, type WrittenArea } from '../src/abroad/areas.ts';
import { kindOf } from '../src/abroad/kinds.ts';
import { questionsFor } from '../src/abroad/questions.ts';
import { newFolder } from './world.ts';

const [KOSTUR, RESEN] = readAreas(`
GR makedoniya
Q3556641+Q180388 Костур

MK makedoniya
Q159440 Ресен
`) as [WrittenArea, WrittenArea];

describe('the areas', () => {
  it('are read with their units, of which the first is their number', () => {
    expect(KOSTUR).toEqual({
      ...{ id: 'Q3556641', country: 'GR', land: 'makedoniya', name: 'Костур' },
      ...{ nameLatin: 'Kostur', units: ['Q3556641', 'Q180388'] },
    });
    expect(RESEN).toMatchObject({ country: 'MK', units: ['Q159440'] });
  });

  it('lie in every land, and no unit in two of them', () => {
    expect(new Set(AREAS.map(({ land }) => land))).toEqual(new Set(LANDS.map(({ id }) => id)));
    const units = AREAS.flatMap((area) => area.units);
    expect(new Set(units).size).toBe(units.length);
  });
});

describe('questionsFor', () => {
  it('asks for the places and the names of twelve areas at once, country by country', () => {
    const many = Array.from({ length: 13 }, (_, at) => ({ ...KOSTUR, units: [`Q${at + 1}`] }));
    const questions = questionsFor([...many, RESEN]);
    expect(Object.keys(questions)).toEqual([
      ...['places-GR-1.rq', 'names-GR-1.rq', 'places-GR-2.rq', 'names-GR-2.rq'],
      ...['places-MK-1.rq', 'names-MK-1.rq'],
    ]);
    expect(questions['places-GR-1.rq']).toContain('wd:Q11 wd:Q12 }');
    expect(questions['places-GR-2.rq']).toContain('VALUES ?unit { wd:Q13 }');
  });

  it('asks for the names in Bulgarian, Turkish and the language of the state', () => {
    expect(questionsFor([RESEN])['names-MK-1.rq']).toContain('IN ("bg", "tr", "mk")');
    const turkish = questionsFor([{ ...RESEN, country: 'TR' }]);
    expect(turkish['names-TR-1.rq']).toContain('IN ("bg", "tr"))');
  });
});

describe('readAnswers', () => {
  const wd = (id: string) => `http://www.wikidata.org/entity/${id}`;
  const PLACES = 'place,unit,title,kind,point';
  const NAMES = 'place,name,language,from,since,until';

  function folderWith(places: readonly string[], names: readonly string[] = []): string {
    const folder = newFolder();
    expect(writeQuestions(folder, [KOSTUR], '2026-12-25')).toBe(2);
    const write = (file: string, lines: readonly string[]) => {
      writeFileSync(path.join(folder, file), `${lines.join('\r\n')}\r\n`);
    };
    write('places-GR-1.csv', [PLACES, ...places]);
    write('names-GR-1.csv', [NAMES, ...names]);
    return folder;
  }

  it('makes one place of all its rows', () => {
    const row = (unit: string, kind: string, point: string) =>
      [wd('Q6728474'), wd(unit), 'Загоричани', wd(kind), point].join(',');
    const folder = folderWith([
      row('Q3556641', 'Q532', 'Point(21.4444444 40.56)'),
      row('Q3556641', 'Q486972', 'Point(21.5 40.6)'),
      row('Q180388', 'Q532', 'Point(21.4444444 40.56)'),
    ]);
    expect(readAnswers(folder, [KOSTUR])).toEqual({
      askedOn: '2026-12-25',
      places: [
        {
          ...{ wikidata: 'Q6728474', title: 'Загоричани', latitude: 40.56, longitude: 21.44444 },
          ...{ kinds: ['Q532', 'Q486972'], units: ['Q3556641', 'Q180388'] },
        },
      ],
      names: [],
    });
  });

  it('leaves out a place without a point on the earth', () => {
    const unknown = [wd('Q1'), wd('Q180388'), 'Някъде', wd('Q532'), wd('Q111')].join(',');
    const onMars = [wd('Q2'), wd('Q180388'), 'Другаде', wd('Q532'), `<${wd('Q111')}> Point(1 2)`];
    expect(readAnswers(folderWith([unknown, onMars.join(',')]), [KOSTUR]).places).toEqual([]);
  });

  it('reads the names with their years', () => {
    const names = [
      [wd('Q6728474'), 'Βασιλειάδα', 'el', 'label', '', ''].join(','),
      [wd('Q6728474'), 'Ζαγορίτσανη', 'el', 'official', '', '1928-01-01T00:00:00Z'].join(','),
    ];
    expect(readAnswers(folderWith([], names), [KOSTUR]).names).toEqual([
      { wikidata: 'Q6728474', name: 'Βασιλειάδα', language: 'el', from: 'label' },
      {
        ...{ wikidata: 'Q6728474', name: 'Ζαγορίτσανη', language: 'el', from: 'official' },
        until: 1928,
      },
    ]);
  });

  it('refuses answers to other questions than those of today', () => {
    const folder = folderWith([]);
    const file = path.join(folder, 'names-GR-1.rq');
    writeFileSync(file, readFileSync(file, 'utf8').replace('"tr"', '"en"'));
    expect(() => readAnswers(folder, [KOSTUR])).toThrow(
      'names-GR-1.rq is no longer what we ask. Write the questions again with --ask.',
    );
  });
});

describe('kindOf', () => {
  const TOWN = 'Q3957';
  const VILLAGE = 'Q532';
  const SETTLEMENT = 'Q486972';
  const FORMER = 'Q22674925';
  const QUARTER = 'Q123705';
  const MONASTERY = 'Q44613';

  it.each([
    [[TOWN], 'existing town'],
    [[TOWN, VILLAGE, FORMER], 'existing town'],
    [[VILLAGE], 'existing village'],
    [[SETTLEMENT], 'existing village'],
    [[VILLAGE, MONASTERY], 'existing village'],
    [[FORMER], 'abandoned village'],
    [[VILLAGE, FORMER], 'abandoned village'],
    [[VILLAGE, QUARTER], 'existing quarter'],
    [[SETTLEMENT, QUARTER], 'existing quarter'],
  ])('takes %j for an %s', (kinds, expected) => {
    const found = kindOf(kinds);
    expect(`${found?.status} ${found?.kind}`).toBe(expected);
  });

  it.each([[[]], [[QUARTER]], [[MONASTERY]], [[SETTLEMENT, MONASTERY]], [['Q5']]])(
    'finds no settlement in %j',
    (kinds) => {
      expect(kindOf(kinds)).toBeUndefined();
    },
  );
});
