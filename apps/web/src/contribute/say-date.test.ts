import { expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { sayDate } from './say-date.ts';

it.each([
  ['1935', '1935 г.', '1935'],
  ['1935~', 'около 1935 г.', 'about 1935'],
  ['1935?', 'може би 1935 г.', 'perhaps 1935'],
  ['1935%', 'може би 1935 г.', 'perhaps 1935'],
  ['1935-06', 'юни 1935 г.', 'June 1935'],
  ['1935-06-12', '12 юни 1935 г.', 'June 12, 1935'],
  ['193X', '1930-те години', 'the 1930s'],
  ['190X', 'първите десет години на 20. век', 'the first ten years of the 20th century'],
  ['18XX', '19. век', 'the 19th century'],
  ['20XX', '21. век', 'the 21st century'],
  ['../1912', 'не по-късно от 1912 г.', 'not later than 1912'],
  ['1944/..', 'не по-рано от 1944 г.', 'not earlier than 1944'],
  ['1912/1918', 'между 1912 г. и 1918 г.', 'between 1912 and 1918'],
  ['nonsense', '', ''],
])('says %s in words', (edtf, inBulgarian, inEnglish) => {
  expect(sayDate(edtf, bg.tell.dates, 'bg')).toBe(inBulgarian);
  expect(sayDate(edtf, en.tell.dates, 'en')).toBe(inEnglish);
});
