import { expect, it, vi } from 'vitest';
import { whereItBroke, writeRecord } from './record.ts';

it('writes one line of JSON for each request', () => {
  const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const record = { requestId: 'r-1', route: 'GET /api/v1/health', status: 200, milliseconds: 3 };
  writeRecord(record);
  const [line] = write.mock.calls[0] ?? [];
  expect(line).toMatch(/^\{[^\n]*\}\n$/u);
  expect(JSON.parse(String(line))).toEqual({ time: expect.any(String) as string, ...record });
});

it('names the place of a mistake without its text, however long that is', () => {
  const error = new RangeError('Иван Примеров\n    lives at this address');
  const broken = whereItBroke(error);
  expect(broken.name).toBe('RangeError');
  expect(broken.at[0]).toMatch(/^at .*record\.test\.ts/u);
  expect(broken.at.length).toBeLessThanOrEqual(8);
  expect(JSON.stringify(broken)).not.toMatch(/Иван|address/u);
});

it('copes with whatever is thrown', () => {
  expect(whereItBroke('oops')).toEqual({ name: 'string', at: [] });
  const bare = new Error('no trace');
  delete bare.stack;
  expect(whereItBroke(bare)).toEqual({ name: 'Error', at: [] });
});
