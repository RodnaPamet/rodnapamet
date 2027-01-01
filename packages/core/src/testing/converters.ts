import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { copiesOf, fileKindOf } from '@rodnapamet/domain';
import type { Converters } from '../converters/index.ts';

/**
 * Takes every picture for one of 900 by 600 points and every recording for a silent minute, whatever is in it. A PDF
 * has as many pages as it says itself, such as "%PDF-1.7 with 3 pages", or one. What is written on a page is what is in
 * the file.
 */
export const testConverters: Converters = {
  convert: async ({ type, folder, signal, hidden = [], muted = [], page }) => {
    signal.throwIfAborted();
    const kind = fileKindOf(type);
    const extent = { width: 900, height: 600 };
    const copies =
      kind === 'sound'
        ? [{ name: 'sound' as const, type: 'audio/mp4' as const }]
        : copiesOf(extent).map(({ name }) => ({ name, type: 'image/webp' as const }));
    const made = copies.map((copy) => ({ ...copy, path: path.join(folder, copy.name) }));
    const without = hidden.map((place) => ` without ${Object.values(place).join()}`).join('');
    const silent = muted.map(({ from, to }) => ` silent ${String(from)}-${String(to)}`).join('');
    const of = page === undefined ? '' : ` of page ${String(page)}`;
    for (const { name, path: file } of made)
      await writeFile(file, `a made-up copy: ${name}${of}${without}${silent}`);
    const measures = kind === 'sound' ? { seconds: 60, wave: new Uint8Array(400) } : extent;
    return { copies: made, measures };
  },
  pagesOf: async ({ path: file }) => {
    const [, pages = '1'] = /with (\d+) pages/u.exec(await readFile(file, 'latin1')) ?? [];
    return { pages: Number(pages) };
  },
  read: async ({ path: file, signal }) => {
    signal.throwIfAborted();
    return readFile(file, 'utf8');
  },
  leaks: () => Promise.resolve([]),
};
