import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { copiesOf, fileKindOf } from '@rodnapamet/domain';
import type { Converters } from '../converters/index.ts';

/** Takes every picture for one of 900 by 600 points and every recording for a silent minute, whatever is in it. */
export const testConverters: Converters = {
  convert: async ({ type, folder, signal, hidden = [] }) => {
    signal.throwIfAborted();
    const kind = fileKindOf(type);
    if (kind === 'pdf') return { copies: [], measures: undefined };
    const extent = { width: 900, height: 600 };
    const copies =
      kind === 'picture'
        ? copiesOf(extent).map(({ name }) => ({ name, type: 'image/webp' as const }))
        : [{ name: 'sound' as const, type: 'audio/mp4' as const }];
    const made = copies.map((copy) => ({ ...copy, path: path.join(folder, copy.name) }));
    const without = hidden.map((place) => ` without ${Object.values(place).join()}`).join('');
    for (const copy of made) await writeFile(copy.path, `a made-up copy: ${copy.name}${without}`);
    const measures = kind === 'picture' ? extent : { seconds: 60, wave: new Uint8Array(400) };
    return { copies: made, measures };
  },
  leaks: () => Promise.resolve([]),
};
