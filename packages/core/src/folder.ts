import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** A folder for one piece of work, which is gone with everything in it when the work is done. */
export async function inFolder<Outcome>(
  work: (folder: string) => Promise<Outcome>,
): Promise<Outcome> {
  const folder = await mkdtemp(path.join(tmpdir(), 'rodnapamet-'));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true });
  }
}
