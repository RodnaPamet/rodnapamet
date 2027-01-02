import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { keptKey } from '@rodnapamet/core/archive';
import type { FileStore } from '@rodnapamet/core/files';
import { openSeal } from '@rodnapamet/db';

interface Wish {
  readonly item: string;
  /** A new folder on a disk that only whoever talks to the police can read. */
  readonly folder: string;
  readonly ownerUrl: string | undefined;
  readonly files: FileStore;
  readonly print: (line: string) => void;
  readonly stop: AbortSignal;
}

const ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

/**
 * Brings what was sealed into a folder: the originals under their numbers, and "record.json" with everything that we
 * know. It prints nothing of what is in them. The answer is the exit code of the program.
 */
export async function bringOutSealed(wish: Wish): Promise<number> {
  const { item, folder, ownerUrl, files, print, stop } = wish;
  if (!ownerUrl) {
    print('This needs OWNER_DATABASE_URL, the address of the database for its owner.');
    return 1;
  }
  const sealed = ID.test(item) ? await openSeal(ownerUrl, item) : undefined;
  if (!sealed) {
    print('Nothing with this number is sealed.');
    return 1;
  }
  // Only for whoever started this, and never into a folder that somebody else has prepared.
  await mkdir(folder, { mode: 0o700 });
  const record = JSON.stringify({ item, ...sealed }, null, 2);
  await writeFile(path.join(folder, 'record.json'), record, { mode: 0o600, flag: 'wx' });
  let missing = 0;
  for (const { id } of sealed.kept.files) {
    const saved = await files.save(keptKey(id, 'original'), path.join(folder, id), stop);
    if (!saved) missing += 1;
  }
  const { length } = sealed.kept.files;
  print(
    `Brought out ${String(length - missing)} files and record.json. Kept until ${sealed.keepUntil}.`,
  );
  if (missing > 0) print(`${String(missing)} files are missing in the storage.`);
  return missing === 0 ? 0 : 1;
}
