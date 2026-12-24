import { containsEgn } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { emailOf, nameOf } from './planters.ts';

/** One of 2,000 random ids has ten digits in it that could be an ЕГН, and the API refuses such a text. */
const LIKE_AN_EGN = '88090747-49c5-4115-9f4c-aae96f629b91';

it('gives made-up members names and addresses that the API accepts, whatever their id', () => {
  expect(containsEgn(LIKE_AN_EGN)).toBe(true);
  const member = { kind: 'member', id: LIKE_AN_EGN } as const;
  expect([nameOf(member), emailOf(member)].filter((text) => containsEgn(text))).toEqual([]);
});

it('gives no two of them the same', () => {
  const ids = ['12345678-0000-4000-8000-000000000001', '12345678-0000-4000-8000-000000000002'];
  const texts = ids.flatMap((id) => [
    nameOf({ kind: 'member', id }),
    emailOf({ kind: 'member', id }),
  ]);
  expect(new Set(texts).size).toBe(4);
});
