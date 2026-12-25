import { expect, it } from 'vitest';
import { LONGEST_QUESTION, readQuestion } from './question.ts';
import { soundsTyped } from './typed.ts';

/** What was understood, with one sound for each name. */
const read = (typed: string) => {
  const { isTown, readings } = readQuestion(typed);
  return {
    isTown,
    readings: readings.map(({ sounds, before, within, isGuess }) => ({
      name: sounds[0],
      ...(before.length > 0 && { before: before.map(([sound]) => sound) }),
      ...(within.length > 0 && { within: within.map(([sound]) => sound) }),
      ...(isGuess && { isGuess }),
    })),
  };
};

it.each([
  ['Елена', null],
  ['гр. Елена', true],
  ['гр.Елена', true],
  ['град Елена', true],
  ['ГР Елена', true],
  ['gr. Elena', true],
  ['grad Elena', true],
  ['town Elena', true],
  ['с. Елена', false],
  ['с Елена', false],
  ['село Елена', false],
  ['s. Elena', false],
  ['selo Elena', false],
  ['village Elena', false],
])('reads "%s"', (typed, isTown) => {
  expect(read(typed)).toEqual({ isTown, readings: [{ name: 'elena' }] });
});

it('takes the word "село" alone for a name', () => {
  expect(read('село')).toEqual({ isTown: null, readings: [{ name: 'selo' }] });
});

it.each([
  'Изгрев, общ. Царево, обл. Бургас',
  'Изгрев общ. Царево обл. Бургас',
  'Изгрев общ.Царево обл.Бургас',
  'Изгрев (Царево, Бургас)',
  'Изгрев / Царево / Бургас',
  'Изгрев – Царево - Бургас',
  'с. Изгрев; община Царево; област Бургас',
  'с. Изгрев, 8283, гр. Царево, Бургас',
  'Izgrev, obsht. Tsarevo, obl. Burgas',
])('finds in "%s" where the place lies', (typed) => {
  expect(read(typed).readings).toEqual([{ name: 'izgrev', within: ['tsarevo', 'burgas'] }]);
});

it('listens to an area first when it stands after what is only behind a comma', () => {
  expect(read('Изгрев, Царево, обл. Бургас, България, Европа').readings).toEqual([
    { name: 'izgrev', within: ['burgas', 'tsarevo', soundsTyped('България')[0]] },
  ]);
});

it.each(
  'общ. община обш. обл. област район obsht. obshtina obsh. obst. obl. oblast municipality region district'.split(
    ' ',
  ),
)('knows that a place lies in what follows "%s"', (word) => {
  expect(read(`Изгрев ${word} Царево`).readings).toEqual([{ name: 'izgrev', within: ['tsarevo'] }]);
});

it('guesses where a name ends when nothing says it', () => {
  expect(read('Нова Загора Стара Загора').readings).toEqual([
    { name: 'novazagorastarazagora' },
    { name: 'novazagorastara', within: ['zagora'], isGuess: true },
    { name: 'novazagora', within: ['starazagora'], isGuess: true },
    { name: 'nova', within: ['zagorastarazagora'], isGuess: true },
  ]);
  expect(read('Изгрев Царево, Бургас').readings).toEqual([
    { name: 'izgrevtsarevo', within: ['burgas'] },
    { name: 'izgrev', within: ['burgas', 'tsarevo'], isGuess: true },
  ]);
  expect(read('а б в г д').readings.filter(({ isGuess }) => isGuess)).toHaveLength(3);
});

it('reads a shortened first word with it and without it', () => {
  expect(read('В. Търново').readings).toEqual([
    { name: 'vtarnovo' },
    { name: 'tarnovo', before: ['v'] },
    { name: 'v', within: ['tarnovo'], isGuess: true },
  ]);
  expect(read('Св Влас').readings[1]).toEqual({ name: 'vlas', before: ['sv'] });
  expect(read('Ген. Тошево').readings[1]).toEqual({ name: 'toshevo', before: ['gen'] });
  expect(read('Г Д Дамяново').readings[1]).toEqual({ name: 'damianovo', before: ['g', 'd'] });
  // Nothing but shortened words: one of them may be the name.
  expect(read('Ер').readings).toEqual([{ name: 'er' }]);
  expect(read('Г. Д.').readings[0]).toEqual({ name: 'gd' });
});

it('leaves the shortened words of an area out', () => {
  expect(read('Дебелец, обл. В. Търново').readings).toEqual([
    { name: 'debelets', within: ['tarnovo'] },
  ]);
  expect(read('Дебелец В. Търново').readings[1]).toEqual({
    ...{ name: 'debeletsv', within: ['tarnovo'], isGuess: true },
  });
  expect(read('Дебелец В. Търново').readings[2]).toEqual({
    ...{ name: 'debelets', within: ['tarnovo'], isGuess: true },
  });
});

it('hears nothing in what has no letters, and does not read for ever', () => {
  for (const typed of ['', ' , ', '8283', '№ 7', 'общ. Котел']) {
    expect(readQuestion(typed).readings.flatMap(({ sounds }) => sounds)).toEqual([]);
  }
  const [reading] = readQuestion('Елена'.repeat(50)).readings;
  expect(reading?.sounds[0]).toHaveLength(LONGEST_QUESTION);
});
