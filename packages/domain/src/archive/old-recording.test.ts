import { expect, it } from 'vitest';
import { formOfOldApp, placeOfOldApp, saysNothing } from '../index.ts';

it.each([
  ['с. Абланица, Хаджидимово, Благоевград', 'village', 'Абланица'],
  ['гр. Велико Търново, Велико Търново, Велико Търново', 'town', 'Велико Търново'],
  [' ман. Рилски манастир, Рила, Кюстендил ', 'monastery', 'Рилски манастир'],
])('reads the place "%s"', (written, kind, name) => {
  expect(placeOfOldApp(written)).toMatchObject({ kind, name });
});

it('reads the municipality and the region of a place', () => {
  expect(placeOfOldApp('с. Черни Вит, Тетевен, Ловеч')).toEqual({
    written: 'с. Черни Вит',
    kind: 'village',
    name: 'Черни Вит',
    municipality: 'Тетевен',
    region: 'Ловеч',
  });
});

it.each([
  '',
  'Абланица',
  'с. Абланица',
  'с. Абланица, Хаджидимово',
  'с. Абланица, Хаджидимово, Благоевград, България',
  'кв. Абланица, Хаджидимово, Благоевград',
  'toString Абланица, Хаджидимово, Благоевград',
  'Абланица, Хаджидимово, Благоевград',
])('does not guess what "%s" means', (written) => {
  expect(placeOfOldApp(written)).toBeUndefined();
});

it('knows the two kinds of recordings', () => {
  expect([0, 1, 2, -1].map(formOfOldApp)).toEqual(['values', 'story', undefined, undefined]);
});

it('tells the name of the kind from a description', () => {
  expect(['Ценности', ' история ', 'ПРИКАЗКА'].every(saysNothing)).toBe(true);
  expect(['', 'История на воденицата', 'Ценности и вяра'].some(saysNothing)).toBe(false);
});
