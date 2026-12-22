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

it('takes only lines that are places, because the rest may be words of a person', () => {
  const error = new Error('new words');
  error.stack = [
    'Error: old words',
    'seen    at home (a.ts:1:2)',
    '    at home (a.ts:1:2) with Иван',
    '    at read (a.ts:12:34)',
    '    at b.ts:5:6',
    '    at new Promise (<anonymous>)',
  ].join('\n');
  expect(whereItBroke(error).at).toEqual([
    'at read (a.ts:12:34)',
    'at b.ts:5:6',
    'at new Promise (<anonymous>)',
  ]);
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
