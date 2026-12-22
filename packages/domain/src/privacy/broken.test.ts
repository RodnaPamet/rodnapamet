import { expect, it } from 'vitest';
import { whereItBroke } from './broken.ts';

it('names the place of a mistake without its text, however long that is', () => {
  const error = new RangeError('Иван Примеров\n    at this address\n    at Иван (a.ts:1:2)');
  const broken = whereItBroke(error);
  expect(broken.name).toBe('RangeError');
  expect(broken.at[0]).toMatch(/^at .*broken\.test\.ts/u);
  expect(broken.at.length).toBeLessThanOrEqual(8);
  expect(JSON.stringify(broken)).not.toMatch(/Иван|address/u);
});

it('copes with whatever is thrown', () => {
  expect(whereItBroke('oops')).toEqual({ name: 'string', at: [] });
  const bare = new Error('no trace');
  delete bare.stack;
  expect(whereItBroke(bare)).toEqual({ name: 'Error', at: [] });
});

it('follows the mistake to its cause', () => {
  const error = new Error('outer', { cause: new TypeError('inner') });
  expect(whereItBroke(error)).toMatchObject({ name: 'Error', cause: { name: 'TypeError' } });
});
