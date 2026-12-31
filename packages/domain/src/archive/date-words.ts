/** The words with which people tell a time, in Bulgarian and in English. All in small letters. */
const numbered = (lists: readonly (readonly string[])[], first = 1): ReadonlyMap<string, number> =>
  new Map(lists.flatMap((names, place) => names.map((name) => [name, first + place] as const)));

export const MONTHS = numbered([
  ['януари', 'ян', 'i', 'january', 'jan'],
  ['февруари', 'февр', 'ii', 'february', 'feb'],
  ['март', 'мар', 'iii', 'march', 'mar'],
  ['април', 'апр', 'iv', 'april', 'apr'],
  ['май', 'v', 'may'],
  ['юни', 'vi', 'june', 'jun'],
  ['юли', 'vii', 'july', 'jul'],
  ['август', 'авг', 'viii', 'august', 'aug'],
  ['септември', 'септ', 'ix', 'september', 'sept', 'sep'],
  ['октомври', 'окт', 'x', 'october', 'oct'],
  ['ноември', 'ноем', 'xi', 'november', 'nov'],
  ['декември', 'дек', 'xii', 'december', 'dec'],
]);

export const SEASONS: ReadonlySet<string> = new Set([
  ...['пролет', 'пролетта', 'лято', 'лятото', 'есен', 'есента', 'зима', 'зимата'],
  ...['spring', 'summer', 'autumn', 'fall', 'winter'],
]);

/** The Roman ones are written with Latin letters, or with the Cyrillic letters that look like them. */
export const CENTURIES = numbered(
  [
    ['xv', 'хv', 'петнадесети', 'петнайсети'],
    ['xvi', 'хvi', 'шестнадесети', 'шестнайсети'],
    ['xvii', 'хvii', 'седемнадесети', 'седемнайсети'],
    ['xviii', 'хviii', 'осемнадесети', 'осемнайсети'],
    ['xix', 'хiх', 'деветнадесети', 'деветнайсети'],
    ['xx', 'хх', 'двадесети', 'двайсети', 'миналия', 'last'],
    ['xxi', 'ххi', 'двадесет и първи'],
  ],
  15,
);

export const DECADES: ReadonlyMap<string, string> = new Map([
  ...(['двадесетте', 'двайсетте', 'twenties'] as const).map((name) => [name, '20'] as const),
  ...(['тридесетте', 'трийсетте', 'thirties'] as const).map((name) => [name, '30'] as const),
  ...(['четиридесетте', 'четирийсетте', 'forties'] as const).map((name) => [name, '40'] as const),
  ...(['петдесетте', 'fifties'] as const).map((name) => [name, '50'] as const),
  ...(['шестдесетте', 'шейсетте', 'sixties'] as const).map((name) => [name, '60'] as const),
  ...(['седемдесетте', 'seventies'] as const).map((name) => [name, '70'] as const),
  ...(['осемдесетте', 'eighties'] as const).map((name) => [name, '80'] as const),
  ...(['деветдесетте', 'nineties'] as const).map((name) => [name, '90'] as const),
]);

/** The last two digits of the first and of the last year. */
export const PARTS_OF_CENTURY: ReadonlyMap<string, readonly [string, string]> = new Map<
  string,
  readonly [string, string]
>([
  ...['началото', 'начало', 'beginning', 'start'].map((name) => [name, ['00', '20']] as const),
  ...['средата', 'среда', 'middle'].map((name) => [name, ['40', '60']] as const),
  ...['края', 'край', 'end'].map((name) => [name, ['80', '99']] as const),
]);

const BALKAN = '1912/1913';
const FIRST = '1915/1918';
const SECOND = '1939/1945';

/**
 * What everybody here calls by its name. Where one name stands for several times, all of them are here: "the war"
 * of a grandmother is not that of her grandson. The First World War is the one in which Bulgaria took part.
 */
export const EVENTS: ReadonlyMap<string, readonly string[]> = new Map([
  ...events([BALKAN, FIRST, SECOND], ['войната', 'война', 'the war', 'war']),
  ...events(
    [BALKAN],
    ['балканската война', 'балканските войни', 'балканската', 'balkan war', 'balkan wars'],
  ),
  ...events(
    [FIRST],
    [
      'първата световна война',
      'първата световна',
      'първата война',
      'first world war',
      'world war i',
    ],
  ),
  ...events(
    [SECOND],
    [
      'втората световна война',
      'втората световна',
      'втората война',
      'second world war',
      'world war ii',
    ],
  ),
  ...events(['1877/1878'], ['руско-турската война', 'освободителната война', 'russo-turkish war']),
  ...events(['1878'], ['освобождението', 'liberation']),
  ...events(
    ['../1878'],
    ['турско', 'турско време', 'турско робство', 'османско', 'османско време'],
  ),
  ...events(['1876'], ['априлското въстание', 'april uprising']),
  ...events(['1885'], ['съединението', 'unification']),
  ...events(['1903'], ['илинден', 'илинденското въстание']),
  ...events(['1944'], ['девети септември', '9 септември', '9-ти септември', '9.ix', 'девети']),
  ...events(
    ['1944/1989'],
    ['соца', 'социализма', 'комунизма', 'социалистическо време', 'communism'],
  ),
  ...events(['1989'], ['промените', 'промяната', '10 ноември', 'десети ноември', 'демокрацията']),
]);

function events(times: readonly string[], names: readonly string[]) {
  return names.map((name) => [name, times] as const);
}
