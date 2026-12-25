import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { missingParts, PART_SIZE, partsOf } from './parts.ts';

describe('the parts of a file', () => {
  it('have a length that apps of last year know too', () => {
    expect(PART_SIZE).toBe(8_388_608);
  });

  it.each([
    [1, [1]],
    [PART_SIZE - 1, [PART_SIZE - 1]],
    [PART_SIZE, [PART_SIZE]],
    [PART_SIZE + 1, [PART_SIZE, 1]],
    [2 * PART_SIZE, [PART_SIZE, PART_SIZE]],
    [2 * PART_SIZE + 1, [PART_SIZE, PART_SIZE, 1]],
  ])('of %i bytes', (size, sizes) => {
    expect(partsOf(size)).toEqual(sizes.map((one, before) => ({ number: before + 1, size: one })));
  });

  it('are together the whole file, and only the last one is shorter', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.integer({ min: 1, max: 99 }),
        (size, at) => {
          const parts = partsOf(size, at);
          expect(parts.reduce((sum, part) => sum + part.size, 0)).toBe(size);
          expect(parts.slice(0, -1).every((part) => part.size === at)).toBe(true);
          expect(parts.every((part) => part.size >= 1)).toBe(true);
        },
      ),
    );
  });
});

describe('what is missing', () => {
  const parts = partsOf(25, 10);

  it('is everything at first and nothing at the end', () => {
    expect(missingParts(25, [], 10)).toEqual(parts);
    expect(missingParts(25, parts, 10)).toEqual([]);
  });

  it('is a part that has not come, or came with another length', () => {
    const [first, second, third] = parts;
    expect(missingParts(25, parts.slice(1), 10)).toEqual([first]);
    expect(missingParts(25, [...parts.slice(0, 2), { number: 3, size: 4 }], 10)).toEqual([third]);
    expect(missingParts(25, [{ number: 2, size: 11 }, ...parts.slice(2)], 10)).toEqual([
      first,
      second,
    ]);
  });

  it('is told for the parts that the browsers send, if nothing else is said', () => {
    expect(missingParts(PART_SIZE + 1, [{ number: 1, size: PART_SIZE }])).toEqual([
      { number: 2, size: 1 },
    ]);
  });
});
