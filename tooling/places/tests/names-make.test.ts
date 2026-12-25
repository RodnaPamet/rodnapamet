import { readFileSync } from 'node:fs';
import type { Catalogue, NameLanguage, Settlement } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { makeNames, type NameSources } from '../src/names/make.ts';
import { OURS } from '../src/names/ours.ts';
import type { WikiName } from '../src/names/wikidata.ts';

/** Villages in a row from north to south, 20 km from one another, and the town of the first word. */
function catalogueOf(...names: readonly string[]): Catalogue {
  return {
    validOn: '2025-12-31',
    regions: [],
    municipalities: [],
    settlements: names.map((name, at): Settlement => ({
      ...{ id: at + 1, ekatte: String(at + 1), name, nameLatin: `Latin ${at + 1}` },
      ...{ kind: at === 0 ? 'town' : 'village', municipality: 'BGS17' },
      ...{ latitude: 43.5 - at * 0.18, longitude: 26, status: 'existing' },
    })),
  };
}

const wiki = (at: number, language: NameLanguage, ...names: string[]): WikiName[] =>
  names.map((name) => ({ ekatte: String(at), name, language }));

const geo = (at: number, ...untagged: string[]) => ({
  ...{ names: [`Latin ${at}`], untagged },
  ...{ latitude: 43.5 - (at - 1) * 0.18, longitude: 26 },
});

/** Every name as "settlement kind language name", with its years. */
function make(catalogue: Catalogue, sources: Partial<NameSources>): string[] {
  const none = { geo: [], official: [], other: [], ours: { turkish: {}, mistakes: {} } };
  return makeNames(catalogue, { ...none, ...sources }).map(
    ({ settlement, kind, language, name, since, until }) =>
      [
        `${settlement} ${kind} ${language} ${name}`,
        ...(since === undefined && until === undefined ? [] : [`${since ?? ''}-${until ?? ''}`]),
      ].join(' '),
  );
}

describe('the Bulgarian names', () => {
  const VILLAGES = catalogueOf('Котел', 'Априлово', 'Гранит');

  it('are former names, or only spellings of one', () => {
    expect(
      make(VILLAGES, { geo: [geo(2, 'Lefedzhi', 'Lefedzhii', 'Aprilovo', 'Apriltsi')] }),
    ).toEqual(['2 former bg Априлци', '2 former bg Лефеджи']);
    expect(make(VILLAGES, { geo: [geo(3, 'Granitovo', 'Topuzlar', 'Topuzlari')] })).toEqual([
      '3 spelling bg Гранитово',
      '3 former bg Топузлар',
      '3 spelling bg Топузлари',
    ]);
  });

  it('prefer the spelling of Wikidata, and the most usual one of the maps', () => {
    expect(make(VILLAGES, { geo: [geo(2, 'Lefedzhi')], other: wiki(2, 'bg', 'Лефеджие') })).toEqual(
      ['2 spelling bg Лефеджи', '2 former bg Лефеджие'],
    );
    expect(
      make(VILLAGES, { geo: [geo(3, 'Cherkez-Mesha', 'Cherkes-Mesha', 'Cherkez-Mashe')] }),
    ).toContain('3 former bg Черкез Меша');
  });

  it('keep the years of the official ones, and a dated name counts although it is alike', () => {
    const official: WikiName[] = [
      { ekatte: '3', name: 'Гранитово', language: 'bg', since: 1906, until: 1934 },
      { ekatte: '3', name: 'с. Топузларе', language: 'bg', until: 1906 },
    ];
    expect(make(VILLAGES, { official })).toEqual([
      '3 former bg Гранитово 1906-1934',
      '3 former bg Топузларе -1906',
    ]);
  });

  it('take together the years of one name, if every one is known', () => {
    const official = (...years: Partial<WikiName>[]): WikiName[] =>
      years.map((one) => ({ ekatte: '3', name: 'Топузларе', language: 'bg', ...one }));
    expect(
      make(VILLAGES, {
        official: official({ since: 1890, until: 1900 }, { since: 1912, until: 1934 }, {}),
      }),
    ).toEqual(['3 former bg Топузларе 1890-1934']);
    expect(
      make(VILLAGES, { official: official({ since: 1890, until: 1900 }, { until: 1934 }) }),
    ).toEqual(['3 former bg Топузларе -1934']);
  });

  it('leave out the present name, however it is written', () => {
    expect(
      make(VILLAGES, {
        official: wiki(3, 'bg', 'Гранит', 'село Гранит'),
        geo: [geo(3, 'Granit', 'Granitt', 'Gran')],
      }),
    ).toEqual([]);
  });

  it('leave out what is no name', () => {
    const other = [
      ...wiki(1, 'bg', 'Котелско', 'Котленско', 'Община Котел', 'КОТ', 'градът на възрожденците'),
      ...wiki(2, 'bg', 'Развалина Лефеджи', 'Един два три четири', 'Лефеджи (до 1934)'),
      ...wiki(9, 'bg', 'Никъде'),
    ];
    expect(make(VILLAGES, { other, geo: [geo(2, 'Lefedži', 'Mina Aprilska')] })).toEqual([]);
  });

  it('leave out the name of a neighbour, which a list has mixed up', () => {
    const near = catalogueOf('Котел', 'Априлово', 'Гранит');
    const settlements = near.settlements.map((settlement) =>
      settlement.id === 3 ? { ...settlement, latitude: 43.3 } : settlement,
    );
    expect(make(near, { other: wiki(2, 'bg', 'Гранит') })).toEqual(['2 former bg Гранит']);
    expect(make({ ...near, settlements }, { other: wiki(2, 'bg', 'Гранит') })).toEqual([]);
  });

  it('leave out the mistakes that we know', () => {
    const ours = { turkish: {}, mistakes: { Гранит: ['Топузлар'] } };
    expect(make(VILLAGES, { ours, geo: [geo(3, 'Topuzlar', 'Kirilovo')] })).toEqual([
      '3 former bg Кирилово',
    ]);
  });

  it('are not for places that nobody knows', () => {
    expect(make(VILLAGES, { geo: [{ ...geo(3, 'Topuzlar'), names: ['Nowhere'] }] })).toEqual([]);
  });
});

describe('the foreign names', () => {
  it('are Turkish, Greek and Romanian ones that differ from the present name', () => {
    const catalogue = catalogueOf('Котел', 'Априлово', 'Гранит');
    const other = [
      ...wiki(2, 'tr', 'Lefeci (Bulgaristan)', 'Aprilovo (Bulgaristan)', 'Popovo'),
      ...wiki(3, 'el', 'Στενήμαχος'),
      ...wiki(3, 'ro', 'Turtucaia', 'Turtucaie', 'Turtucaea'),
    ];
    expect(make(catalogue, { other })).toEqual([
      '2 foreign tr Lefeci',
      '3 foreign el Στενήμαχος',
      '3 foreign ro Turtucaia',
      '3 spelling ro Turtucaie',
    ]);
  });

  it('need a former name that sounds alike, if there are two settlements of one name', () => {
    const catalogue = catalogueOf('Котел', 'Бяла река', 'Бяла река', 'Чубра');
    const other = [2, 3].flatMap((at) =>
      wiki(at, 'tr', 'Akdere, Bulgaristan', 'Çobandere (Bulgaristan)'),
    );
    expect(make(catalogue, { other, geo: [geo(2, 'Ak-Dere'), geo(3, 'Chovan')] })).toEqual([
      '2 former bg Ак дере',
      '2 foreign tr Akdere',
      '3 former bg Чован',
      '3 foreign tr Çobandere',
    ]);
    expect(make(catalogue, { other, geo: [geo(3, 'Chovandere')] })).toEqual([
      '3 former bg Човандере',
      '3 foreign tr Çobandere',
    ]);
  });

  it('are chosen by a person for the towns', () => {
    const catalogue = catalogueOf('Котел', 'Априлово');
    const other = wiki(1, 'tr', 'Kazan', 'Kotel', 'Sliven');
    const ours = { turkish: { Котел: ['Kazan'] }, mistakes: {} };
    expect(make(catalogue, { other, ours })).toEqual(['1 foreign tr Kazan']);
  });

  it.each([
    ['Котел', 'Kazancık'],
    ['Априлово', 'Lefeci'],
  ])('stop the import, if the one chosen for %s is no longer there', (town, name) => {
    const other = [...wiki(1, 'tr', 'Kazan'), ...wiki(2, 'tr', 'Lefeci')];
    expect(() =>
      make(catalogueOf('Котел', 'Априлово'), {
        other,
        ours: { turkish: { [town]: [name] }, mistakes: {} },
      }),
    ).toThrow(`Wikidata no longer has the name "${name}" for ${town}.`);
  });
});

describe('what we know better', () => {
  const { settlements } = JSON.parse(
    readFileSync(new URL('../../../packages/db/data/places.json', import.meta.url), 'utf8'),
  ) as Catalogue;

  it.each(Object.keys(OURS.turkish))('is about one town: %s', (town) => {
    expect(settlements.filter(({ name, kind }) => name === town && kind === 'town')).toHaveLength(
      1,
    );
  });

  it.each(Object.keys(OURS.mistakes))('is about a settlement that exists: %s', (present) => {
    expect(settlements.some(({ name }) => name === present)).toBe(true);
  });
});
