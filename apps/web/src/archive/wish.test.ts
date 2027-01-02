import { expect, it } from 'vitest';
import { queryOf, wishIn } from './wish.ts';

it('reads what somebody looks for out of the address, and nothing else', () => {
  expect(wishIn('?typed=+Баба%20Донка+&kind=photo&from=1910&utm_source=letter&page=3')).toEqual({
    ...{ typed: 'Баба Донка', kind: 'photo', from: '1910' },
  });
  for (const nothing of ['', '?', '?typed=&area=++', '?something=else'])
    expect(wishIn(nothing)).toEqual({});
});

it('writes it into an address without what is empty', () => {
  expect(queryOf({ typed: 'мама & тате', family: '', place: '12' })).toBe(
    `${new URLSearchParams({ typed: 'мама & тате' }).toString()}&place=12`,
  );
  expect(queryOf({})).toBe('');
  const wish = { typed: 'Нѣда', family: 'Колева', area: 'gabrovo', from: '1910', to: '1919' };
  expect(wishIn(`?${queryOf(wish)}`)).toEqual(wish);
});
