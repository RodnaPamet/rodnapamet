import { describe, expect, it } from 'vitest';
import type { SettlementKind } from '../places/catalogue.ts';
import type { PlaceNameKind } from '../places/names.ts';
import { COUNTRY_NAMES } from './countries.ts';
import { searchEntries } from './entries.ts';
import { readQuestion } from './question.ts';
import { rank, type Candidate } from './rank.ts';

interface Place {
  readonly id: string;
  readonly name: string;
  readonly kind?: SettlementKind;
  readonly nameKind?: PlaceNameKind;
  readonly obscurity?: number;
  readonly areas?: readonly string[];
}

const candidatesOf = ({
  id,
  name,
  kind = 'village',
  nameKind = 'present',
  obscurity = 30,
  areas = [],
}: Place): Candidate[] =>
  searchEntries(name, 'bg').map((entry) => ({
    ...{ settlement: id, nameKind, isTown: kind === 'town', obscurity },
    ...{ areas: [...areas, ...COUNTRY_NAMES.BG], ...entry },
  }));

/** The numbers of these places in the order in which a search for this brings them. */
const order = (typed: string, ...places: Place[]) =>
  rank(readQuestion(typed), places.flatMap(candidatesOf))
    .map(({ settlement }) => settlement)
    .join(' ');

const named = (...names: string[]): Place[] =>
  names.map((name, at) => ({ id: String(at + 1), name }));

/** How far a place is from what was typed: so well must an equal be known to come before it. */
const distance = (typed: string, place: Omit<Place, 'id'>, exact: Partial<Place> = {}) => {
  const isBehind = (obscurity: number) =>
    order(
      typed,
      { ...place, id: 'place', obscurity: 0 },
      { ...place, name: typed, nameKind: 'present', ...exact, id: 'exact', obscurity },
    ).startsWith('exact');
  return Array.from({ length: 200 }, (_, at) => at).filter(isBehind).length;
};

describe('the order of the places that fit', () => {
  it('begins with the name itself, then what it begins, then what it nearly is', () => {
    const places = named('Белинташ', 'Пелин', 'Белин', 'Белинци', 'Белан', 'Враца');
    expect(order('Белин', ...places)).toBe('3 4 1 2 5');
  });

  it('puts the place that more people know before its equals', () => {
    expect(
      order(
        'Сопот',
        { id: '1', name: 'Сопот' },
        { id: '2', name: 'Сопот', kind: 'town', obscurity: 10 },
      ),
    ).toBe('2 1');
  });

  it('follows the word before the name, unless there is no such place', () => {
    const town: Place = { id: '1', name: 'Елена', kind: 'town', obscurity: 10 };
    const village: Place = { id: '2', name: 'Елена' };
    expect(order('Елена', town, village)).toBe('1 2');
    expect(order('гр. Елена', village, town)).toBe('1 2');
    expect(order('с. Елена', town, village)).toBe('2 1');
    expect(order('с. Елена', town)).toBe('1');
  });

  it.each([
    [', Бургас', '1'],
    [', бургаско', '1'],
    [' Плевен', '2'],
    [' Левски', '2'],
    [' Благоевградска област', '3'],
    [' общ. Венец', '4'],
    [', обл. Шум', '4'],
    [', Шумин', '4'],
    [', Плевен, България', '2'],
  ])('follows what is said after a name: "%s"', (where, id) => {
    const izgrev = (at: string, ...areas: string[]) => ({ id: at, name: 'Изгрев', areas });
    const places = [
      izgrev('1', 'Царево', 'Бургас'),
      izgrev('2', 'Левски', 'Плевен'),
      izgrev('3', 'Благоевград', 'Благоевград'),
      izgrev('4', 'Венец', 'Шумен'),
    ];
    expect(order(`Изгрев${where}`, ...places)[0]).toBe(id);
    expect(order(`Изгрев${where}`, ...places.toReversed())[0]).toBe(id);
  });

  it('prefers the name of today, and a whole name to the end of one', () => {
    expect(
      order(
        'Търново',
        { id: '1', name: 'Търново', nameKind: 'former' },
        { id: '2', name: 'Търново' },
      ),
    ).toBe('2 1');
    expect(order('Баня', { id: '1', name: 'Горна Баня' }, { id: '2', name: 'Баня' })).toBe('2 1');
  });
});

it('gives each settlement once, by the name that fits best', () => {
  const [found, ...others] = rank(readQuestion('Фердинанд'), [
    ...candidatesOf({ id: '1', name: 'Монтана' }),
    ...candidatesOf({ id: '1', name: 'Фердинандово', nameKind: 'former' }),
    ...candidatesOf({ id: '1', name: 'Фердинанд', nameKind: 'former' }),
    ...candidatesOf({ id: '1', name: 'Фердинанд', nameKind: 'spelling' }),
  ]);
  expect(found).toMatchObject({ settlement: '1', sound: 'ferdinand', nameKind: 'former' });
  expect(others).toEqual([]);
});

it('puts what is less likely further away', () => {
  const name = 'Драганово';
  const distances = [
    distance(name, { name }),
    distance(name, { name, nameKind: 'former' }),
    distance(name, { name: 'Горно Драганово' }),
    distance('Драганов', { name }),
    distance('Драган', { name }),
    distance('Драга', { name }),
    // Two mistakes that nobody hears, one that is heard, and more of both.
    distance('Драгуново', { name }),
    distance('Драманово', { name }),
    distance('Драгунуво', { name }),
    distance('Драгунув', { name: 'Драгановци' }),
  ];
  expect(distances[0]).toBe(0);
  expect(distances.at(-1)).toBeLessThan(100);
  expect(distances).toEqual([...new Set(distances)].toSorted((a, b) => a - b));
  // Of a few letters one cannot say how many are still to come.
  expect(distance('Драг', { name })).toBe(distance('Драга', { name }));
  expect(distance('Дра', { name })).toBe(distance('Драга', { name }));
});

it('shows a place that lies elsewhere, but late', () => {
  const name = 'Изгрев';
  const there = { name, areas: ['Царево'] };
  expect(distance('Изгрев, Царево', { name, areas: ['Царево'] }, there)).toBe(0);
  const elsewhere = distance('Изгрев, Царево', { name, areas: ['Варна'] }, there);
  expect(elsewhere).toBeGreaterThan(distance('Изгреф', { name }));
  expect(elsewhere).toBeLessThan(100);
  // Without a comma nobody can say whether the last word is a place that it lies in.
  expect(order('Изгрев Царево', { id: '1', name, areas: ['Варна'] })).toBe('');
  expect(order('Изгрев Царево', { id: '1', name, areas: ['Царево'] })).toBe('1');
});

it('puts the shorter of two names first that fit equally well', () => {
  expect(order('Драго', ...named('Драгомирово', 'Драгостино', 'Драгомиров'))).toBe('2 3 1');
});

it('weighs a mistake in a short name more', () => {
  expect(distance('Елина', { name: 'Елена' })).toBeGreaterThan(
    distance('Калиново', { name: 'Каленово' }),
  );
  expect(distance('Калино', { name: 'Калено' })).toBe(distance('Калиново', { name: 'Каленово' }));
});

it('leaves out what does not fit', () => {
  expect(order('Драгостин', ...named('Драганово'))).toBe('');
  expect(order('Лом', ...named('Дом', 'Лом'))).toBe('2');
  expect(order('Рила', ...named('Бира', 'Рибла'))).toBe('2');
  // Both have only the bones "л" and "м", as many names have.
  expect(order('Лиме', ...named('Елам', 'Лома'))).toBe('');
});

describe('a shortened word before the name', () => {
  it('is the beginning of the one before the end', () => {
    const places = named('Горно Търново', 'Велико Търново', 'Търново');
    expect(order('В. Търново', ...places)).toBe('2 3 1');
    expect(distance('В. Търново', { name: 'Велико Търново' }, { name: 'Велико Търново' })).toBe(0);
    expect(order('Ч. бряг', ...named('Голям бряг', 'Черни бряг'))).toBe('2');
    // On some telephones "J" is "Ж", in German letters it is "Й".
    expect(order('J. bryag', ...named('Йовков бряг', 'Жълти бряг', 'Черни бряг'))).toBe('1 2 3');
  });
});

it.each([
  ['Благоевград', 'благоевградско'],
  ['Бургас', 'бургаско', 'Бургаска област', 'бургаския'],
  ['Варна', 'варненско'],
  ['Велико Търново', 'великотърновско', 'търновско', 'Търново', 'В. Търново'],
  ['Видин', 'видинско', 'Вид'],
  ['Враца', 'врачанско'],
  ['Габрово', 'габровско', 'Gabrovo'],
  ['Добрич', 'добричко'],
  ['Кърджали', 'кърджалийско'],
  ['Кюстендил', 'кюстендилско'],
  ['Ловеч', 'ловешко', 'ловешки'],
  ['Монтана', 'монтанско'],
  ['Пазарджик', 'пазарджишко'],
  ['Перник', 'пернишко'],
  ['Плевен', 'плевенско', 'Плевин'],
  ['Пловдив', 'пловдивско', 'Плофдив'],
  ['Разград', 'разградско'],
  ['Русе', 'русенско'],
  ['Силистра', 'силистренско'],
  ['Сливен', 'сливенско'],
  ['Смолян', 'смолянско'],
  ['София', 'софийско'],
  ['Стара Загора', 'старозагорско', 'Загора'],
  ['Търговище', 'търговищко'],
  ['Хасково', 'хасковско'],
  ['Шумен', 'шуменско'],
  ['Ямбол', 'ямболско'],
])('knows what people call the region of %s, and mixes it up with no other', (region, ...ways) => {
  const places = REGIONS.map((name) => ({ id: name, name: 'Изгрев', areas: [name] }));
  const isThere = (way: string) => {
    const known = { name: 'Изгрев', areas: [way] };
    return distance(`Изгрев, ${way}`, { ...known, areas: [region] }, known) === 0;
  };
  for (const way of [region, ...ways]) {
    expect(order(`Изгрев, ${way}`, ...places).startsWith(region), way).toBe(true);
    expect(isThere(way), way).toBe(true);
  }
});

const REGIONS =
  'Благоевград Бургас Варна Видин Враца Габрово Добрич Кърджали Кюстендил Ловеч Монтана Пазарджик Перник Плевен Пловдив Разград Русе Силистра Сливен Смолян София Търговище Хасково Шумен Ямбол'
    .split(' ')
    .concat('Велико Търново', 'Стара Загора');
