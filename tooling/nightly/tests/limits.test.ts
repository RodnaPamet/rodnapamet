import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import type { Pages } from '../src/measure.ts';

const read = (file: string): unknown =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, '../../..', file), 'utf8'));
const pages = Object.values(read('speed.json') as Pages);

it('times every type of page that has a download budget', () => {
  // The large map opens within a page, and brings only files that lie ready.
  const types = Object.keys(read('budgets.json') as object).filter((one) => one !== 'large-map');
  expect(Object.keys(read('speed.json') as object)).toEqual(expect.arrayContaining(types));
});

it('lets about as many visitors in as the site is planned for', () => {
  // 1,000 people online, each opening a page every half minute.
  expect(pages.reduce((sum, { perSecond }) => sum + perSecond, 0)).toBeGreaterThanOrEqual(33);
});

it('asks for no more patience than the roadmap allows', () => {
  for (const { limit } of pages) expect(limit).toBeLessThanOrEqual(500);
});
