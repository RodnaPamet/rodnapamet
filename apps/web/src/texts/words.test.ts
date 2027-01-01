import { describe, expect, test } from 'vitest';
import { beginningOf, nameOf } from './words.ts';

describe('the name of a page', () => {
  const names = { page: '{title}, страница {number}', sound: '{title}, {part}: {from}-{to}' };

  test('has its number if it is from a book', () => {
    expect(nameOf(names, 'Песни', { number: 12, sound: null })).toBe('Песни, страница 12');
  });

  test('has its times if it is from a recording', () => {
    const sound = { part: 2, seconds: 4000, from: 3600, to: 4000 };
    expect(nameOf(names, 'Разговор', { number: 9, sound })).toBe('Разговор, 2: 1:00:00-1:06:40');
  });
});

describe('the beginning of a line', () => {
  const text = `0:05 Първо\n0:10 ${'дълъг ред '.repeat(9)}`;

  test.each([
    [1, '0:05 Първо'],
    [2, '0:10 дълъг ред дълъг ред дълъг ред дълъг…'],
    [3, ''],
  ])('%i', (line, beginning) => {
    expect(beginningOf(text, line)).toBe(beginning);
  });
});
