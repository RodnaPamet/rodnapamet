import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { prepareK6 } from './k6.ts';

it('builds k6 once, at one version', () => {
  const cache = mkdtempSync(path.join(tmpdir(), 'cache-'));
  const go = vi.fn((_: string[], folder: string) => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'k6'), '');
  });
  const program = prepareK6(cache, go);
  expect(prepareK6(cache, go)).toBe(program);
  expect(go).toHaveBeenCalledExactlyOnceWith(
    ['install', expect.stringMatching(/^go\.k6\.io\/k6@v\d+\.\d+\.\d+$/u)],
    path.dirname(program),
  );
  rmSync(cache, { recursive: true });
});
