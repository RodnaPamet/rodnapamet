import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { countedOn, type CountedTree, publicTotal } from './public-total.ts';

/** People with their own ids, from a number on. */
const people = (count: number, from = 0) =>
  Array.from({ length: count }, (_, n) => `person ${from + n}`);

const tree = (circle: string, deceased: readonly string[], isVerified = true): CountedTree => ({
  circle,
  isVerified,
  deceased,
});

describe('a number for everybody', () => {
  it('needs ten dead people from three families', () => {
    const [first, second] = [tree('one', people(4)), tree('two', people(4, 4))];
    expect(publicTotal([first, second, tree('three', people(2, 8))])).toBe(10);
    // Nine people, then two trees.
    expect(publicTotal([first, second, tree('three', people(1, 8))])).toBeUndefined();
    expect(publicTotal([first, tree('two', people(40, 4))])).toBeUndefined();
    expect(publicTotal([])).toBeUndefined();
  });

  it('is not there for one owner with three trees', () => {
    const three = [0, 10, 20].map((from) => tree('one', people(10, from)));
    expect(publicTotal(three)).toBeUndefined();
  });

  it('counts somebody who stands in several trees once', () => {
    const same = ['one', 'two', 'three'].map((circle) => tree(circle, people(9)));
    expect(publicTotal(same)).toBeUndefined();
    expect(publicTotal([...same, tree('three', ['one more'])])).toBe(10);
  });

  it('leaves out owners whom nobody has verified, with everybody in their trees', () => {
    const [first, second] = [tree('one', people(10)), tree('two', people(10, 10))];
    expect(publicTotal([first, second, tree('three', people(10, 20), false)])).toBeUndefined();
    const all = [first, second, tree('three', people(5, 20)), tree('four', people(80, 25), false)];
    expect(publicTotal(all)).toBe(20);
  });

  it('does not take an empty tree for a family', () => {
    const all = [tree('one', people(10)), tree('two', people(10, 10)), tree('three', [])];
    expect(publicTotal(all)).toBeUndefined();
  });

  it.each([
    [10, 10],
    [19, 10],
    [99, 90],
    [100, 100],
    [119, 110],
    [999, 990],
    [1234, 1200],
    [12_999, 12_000],
  ])('says of %i people that there are %i', (count, shown) => {
    const few = [tree('one', people(1)), tree('two', people(1, 1))];
    expect(publicTotal([...few, tree('three', people(count - 2, 2))])).toBe(shown);
  });

  it('is never more than the truth, and never an exact small one', async () => {
    const some = fc.record({
      circle: fc.constantFrom('one', 'two', 'three', 'four'),
      isVerified: fc.boolean(),
      deceased: fc.array(
        fc.nat(60).map((n) => `person ${n}`),
        { maxLength: 20 },
      ),
    });
    await fc.assert(
      fc.property(fc.array(some, { maxLength: 8 }), (trees) => {
        const total = publicTotal(trees);
        if (total === undefined) return;
        expect(total).toBeGreaterThanOrEqual(10);
        expect(total % 10).toBe(0);
        expect(total).toBeLessThanOrEqual(new Set(trees.flatMap((one) => one.deceased)).size);
      }),
    );
  });
});

describe('the day of the numbers', () => {
  it.each([
    ['2027-01-01T00:00:00Z', '2027-01-01'],
    ['2027-03-31T23:59:59Z', '2027-01-01'],
    ['2027-04-01T00:00:00Z', '2027-04-01'],
    ['2027-12-25T05:00:00Z', '2027-10-01'],
  ])('on %s is %s', (now, day) => {
    expect(countedOn(new Date(now)).toISOString()).toBe(`${day}T00:00:00.000Z`);
  });
});
