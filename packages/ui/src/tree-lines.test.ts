import { describe, expect, it } from 'vitest';
import { CARD, linesOf, intoView, placeAt, sizeOf, type TreePerson } from './tree-lines.ts';

const person = (id: string, column: number, row: number): TreePerson => ({
  id,
  name: id,
  about: '',
  branch: 'father',
  at: placeAt(column, row),
});

const mother = person('mother', 1, 0);
const father = person('father', 0, 0);
const first = person('first', 0, 1);
const second = person('second', 1, 1);

/** The points a line passes, so that a test can say where it goes and not how it is written. */
const points = (line: string) => {
  let x = 0;
  let y = 0;
  return [...line.matchAll(/([MHV])([\d.]+)(?: ([\d.]+))?/gu)].map(([, step, a, b]) => {
    if (step !== 'V') x = Number(a);
    if (step === 'V') y = Number(a);
    if (b !== undefined) y = Number(b);
    return [x, y];
  });
};

describe('linesOf', () => {
  it('joins a couple between their cards, from left to right', () => {
    const [line = ''] = linesOf(
      [mother, father],
      [{ parents: ['mother', 'father'], children: [] }],
    );
    expect(points(line)).toEqual([
      [father.at.x + CARD.width, father.at.y + CARD.height / 2],
      [mother.at.x, father.at.y + CARD.height / 2],
    ]);
  });

  it('leads from between the parents to the middle of each child', () => {
    const [line = ''] = linesOf(
      [mother, father, first, second],
      [{ parents: ['father', 'mother'], children: ['first', 'second'] }],
    );
    const passed = points(line);
    const between = (father.at.x + mother.at.x + CARD.width) / 2;
    expect(passed).toContainEqual([between, father.at.y + CARD.height / 2]);
    expect(passed).toContainEqual([first.at.x + CARD.width / 2, first.at.y]);
    expect(passed).toContainEqual([second.at.x + CARD.width / 2, second.at.y]);
  });

  it('starts under the card of a single parent', () => {
    const [line = ''] = linesOf([father, first], [{ parents: ['father'], children: ['first'] }]);
    expect(points(line)[0]).toEqual([father.at.x + CARD.width / 2, father.at.y + CARD.height]);
  });

  it('draws nothing for people who are not on the sheet', () => {
    expect(linesOf([first], [{ parents: ['father'], children: ['first'] }])).toEqual([]);
    expect(linesOf([father], [{ parents: ['father'], children: ['first'] }])).toEqual([]);
  });
});

describe('sizeOf', () => {
  it('has room for every card and an edge around them', () => {
    expect(sizeOf([first, mother])).toEqual({
      width: mother.at.x + CARD.width + CARD.margin,
      height: first.at.y + CARD.height + CARD.margin,
    });
  });

  it('is only the edge when nobody is on the sheet', () => {
    expect(sizeOf([])).toEqual({ width: CARD.margin, height: CARD.margin });
  });
});

describe('intoView', () => {
  const window = { from: 100, size: 300 };

  it('leaves the sheet where it is while the card can be seen', () => {
    expect(intoView({ from: 100, size: 80 }, window)).toBe(100);
    expect(intoView({ from: 320, size: 80 }, window)).toBe(100);
  });

  it.each([
    ['before the window', 99],
    ['behind the window', 321],
  ])('brings a card %s to the middle', (_, from) => {
    const start = intoView({ from, size: 80 }, window);
    expect(from - start).toBe(start + window.size - (from + 80));
  });
});
