import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readingOf } from '@rodnapamet/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localConverters } from '../../src/converters/local.ts';
import limits from './golden/limits.json' with { type: 'json' };

/**
 * How well a program reads Bulgarian print: in "golden" lie six pages, what is really written on them, and how many
 * signs of a hundred may be wrong at most. Where the pages come from is in docs/provenance.md, and why we measure is
 * in docs/adr/0046. Whoever makes the reading better lowers the limits.
 */
const GOLDEN = fileURLToPath(new URL('./golden/', import.meta.url));

/** How far below its limit a page may stay before the limit has to follow. */
const SLACK = 1;

let folder = '';
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'reading-'));
});
afterAll(() => rm(folder, { recursive: true }));

describe('the program that reads', () => {
  const converters = localConverters({ isLocked: false });

  it.for(Object.entries(limits))('reads "%s" with no more mistakes than before', async (page) => {
    const [name, limit] = page;
    const task = {
      path: path.join(GOLDEN, `${name}.webp`),
      folder,
      signal: new AbortController().signal,
    };
    const { text } = readingOf(await converters.read(task));
    const wrong = shareOfMistakes(await readFile(path.join(GOLDEN, `${name}.txt`), 'utf8'), text);

    expect(wrong).toBeLessThanOrEqual(limit);
    expect(wrong, `Lower the limit in ${GOLDEN}limits.json.`).toBeGreaterThan(limit - SLACK);
  });
});

/** Lines and the length of a dash do not count. */
const plain = (text: string) => [...text.replace(/--|–/gu, '—').replace(/\s+/gu, ' ').trim()];

/** How many signs one has to add, leave out or change, for each hundred that are really there. */
function shareOfMistakes(written: string, read: string): number {
  const [right, found] = [plain(written), plain(read)];
  let row = Array.from({ length: found.length + 1 }, (_, count) => count);
  for (const [above, sign] of right.entries()) {
    const next = [above + 1];
    for (const [at, other] of found.entries())
      next.push(
        Math.min(
          ...[(row[at + 1] ?? 0) + 1, (next[at] ?? 0) + 1, (row[at] ?? 0) + Number(sign !== other)],
        ),
      );
    row = next;
  }
  return Math.round((1000 * (row.at(-1) ?? 0)) / right.length) / 10;
}
