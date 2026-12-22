import { expect, it, vi } from 'vitest';
import { writeRecord } from './record.ts';

it('writes one line of JSON for each request', () => {
  const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const record = { requestId: 'r-1', route: 'GET /api/v1/health', status: 200, milliseconds: 3 };
  writeRecord(record);
  const [line] = write.mock.calls[0] ?? [];
  expect(line).toMatch(/^\{[^\n]*\}\n$/u);
  expect(JSON.parse(String(line))).toEqual({ time: expect.any(String) as string, ...record });
});
