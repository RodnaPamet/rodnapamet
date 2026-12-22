import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { measureWith, type Order } from './measure.ts';

const ORDER: Order = {
  site: 'http://site.invalid',
  pages: { home: { address: '/', perSecond: 2, limit: 100 } },
  seconds: 10,
};

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'k6-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

/** A program that takes the place of k6 and runs this script. */
function program(script: string): string {
  const file = path.join(folder, 'k6');
  writeFileSync(file, `#!${process.execPath}\n${script}`);
  chmodSync(file, 0o755);
  return file;
}
const answering = (answers: object) =>
  measureWith(program(`console.log(${JSON.stringify(JSON.stringify(answers))})`));

it('tells k6 what to visit and passes on what it found', async () => {
  const measure = measureWith(
    program(`
      const order = JSON.parse(process.argv.find((word) => word.startsWith('ORDER=')).slice(6));
      const right = order.seconds * order.pages.home.perSecond;
      console.log(JSON.stringify({ home: { milliseconds: order.site.length, right, wrong: 0 } }));
    `),
  );
  expect(await measure(ORDER)).toEqual({ home: { milliseconds: 19, right: 20, wrong: 0 } });
});

it.each([
  [
    'wrong answers',
    { home: { milliseconds: 1, right: 19, wrong: 1 } },
    '1 of 20 answers were wrong',
  ],
  ['visits given up', { home: { milliseconds: 1, right: 17, wrong: 0 } }, 'only 17 of 20'],
  ['a page that was not visited', {}, 'only 0 of 20'],
])('does not accept %s', async (_, answers, message) => {
  await expect(answering(answers)(ORDER)).rejects.toThrow(message);
});

it('says why k6 stopped', async () => {
  const measure = measureWith(program(`console.error('no such page'); process.exit(107);`));
  await expect(measure(ORDER)).rejects.toThrow('k6 stopped with 107: no such page');
});

it('says when there is no k6', async () => {
  await expect(measureWith(path.join(folder, 'none'))(ORDER)).rejects.toThrow('ENOENT');
});
