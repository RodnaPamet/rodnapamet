import { describe, expect, it } from 'vitest';
import { announceFile, askForAddresses } from './archive.ts';

describe('what a member wants to send', () => {
  const PHOTO = { type: 'image/jpeg', size: 4_000_000, fingerprint: 'a0'.repeat(32) };
  const isFile = (file: object) => announceFile.body.safeParse({ ...PHOTO, ...file }).success;

  it('is a file of a known type and length, with its fingerprint', () => {
    expect(isFile({})).toBe(true);
    expect(isFile({ type: 'audio/mp4', size: 500 * 1024 * 1024 })).toBe(true);
  });

  it('is nothing else', () => {
    for (const wrong of [
      ...[{ type: 'video/mp4' }, { type: undefined }, { size: 0 }, { size: 0.5 }],
      ...[{ size: 500 * 1024 * 1024 + 1 }, { fingerprint: 'a0' }, { fingerprint: 'A0'.repeat(32) }],
    ]) {
      expect(isFile(wrong), JSON.stringify(wrong)).toBe(false);
    }
  });
});

it('gives addresses for ten different parts at most', () => {
  const areParts = (parts: unknown) => askForAddresses.body.safeParse({ parts }).success;
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  expect([[1], [100], ten].map(areParts)).toEqual([true, true, true]);
  for (const wrong of [undefined, [], [0], [101], [1.5], [2, 2], [...ten, 11]]) {
    expect(areParts(wrong), JSON.stringify(wrong)).toBe(false);
  }
});
