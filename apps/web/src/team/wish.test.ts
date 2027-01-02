import { describe, expect, it } from 'vitest';
import { filled } from './texts.ts';
import { consentsWishOf, wishOf } from './wish.ts';

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';

describe('what somebody of our team looks for', () => {
  it.each([
    [' rada@example.com ', { by: 'email', email: 'rada@example.com' }],
    ['088 123 4567', { by: 'phone', phone: '+359881234567' }],
    [ID, { by: 'id', id: ID }],
    [ID.toUpperCase(), { by: 'id', id: ID }],
  ])('%s is recognised by its look', (text, wish) => {
    expect(wishOf(text)).toEqual(wish);
  });

  it.each(['', 'Рада Петрова', 'rada@', '02 123 45', ID.slice(1)])(
    '"%s" is none of these',
    (text) => {
      expect(wishOf(text)).toBeUndefined();
    },
  );
});

describe('what somebody who calls names', () => {
  it.each([
    ['1234 5678 9012', { by: 'code', code: '123456789012' }],
    ['1234-5678-9012', { by: 'code', code: '123456789012' }],
    ['+359 88 123 4567', { by: 'phone', phone: '+359881234567' }],
    ['rada@example.com', { by: 'email', email: 'rada@example.com' }],
    [ID, { by: 'id', id: ID }],
    [`https://www.rodnapamet.bg/arhiv/${ID}`, { by: 'item', item: ID }],
    [`www.rodnapamet.bg/en/archive/${ID.toUpperCase()}#part-2`, { by: 'item', item: ID }],
    ['https://www.rodnapamet.bg/arhiv', undefined],
    ['1234 5678', undefined],
  ])('is recognised in "%s"', (text, wish) => {
    expect(consentsWishOf(text)).toEqual(wish);
  });
});

describe('a text with places in it', () => {
  it('gets its words, whatever stands in them', () => {
    expect(filled('{a} и {b}, {a}', { a: 1, b: '$&' })).toBe('1 и $&, 1');
  });
});
