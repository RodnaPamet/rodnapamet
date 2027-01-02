import type { Database } from '@rodnapamet/db';
import { createHash } from 'node:crypto';
import { copiesOf, type KeptName } from '@rodnapamet/domain';
import { FileExists, type FileStore, type WaitingFile } from '../files.ts';

export interface Kept extends WaitingFile {
  readonly name: KeptName;
}

const folderOf = (id: string): string => `copies/${id}`;

/** Of what a copy is, if not of a whole picture or recording as it was sent. */
export interface CopyOf {
  /**
   * What is not in it: places of a picture, as numbersOf() writes them, or moments of a recording, as
   * numbersOfMoments() does.
   */
  readonly without?: readonly number[] | undefined;
  /** Which page of a PDF it shows. */
  readonly page?: number | undefined;
}

/**
 * Where it lies in the storage. The originals have a folder of their own, because the storage keeps what was
 * deleted there for some weeks: docs/adr/0040. Copies can be made again. Those that hide some places of a picture, or
 * are silent for some moments, have a key that says which ones, so nobody can get others in their place:
 * docs/adr/0042 and 0053.
 */
export function keptKey(id: string, name: KeptName, { without = [], page }: CopyOf = {}): string {
  if (name === 'original') return `originals/${id}`;
  if (page !== undefined) return `${folderOf(id)}/pages/${String(page)}/${name}`;
  if (without.length === 0) return `${folderOf(id)}/${name}`;
  return `${folderOf(id)}/${createHash('sha256').update(without.join()).digest('hex')}/${name}`;
}

/** Brings files to where they stay. Those of an earlier attempt that did not come to its end are just as good. */
export async function keep(
  id: string,
  all: readonly Kept[],
  files: Pick<FileStore, 'put'>,
  of: CopyOf = {},
): Promise<void> {
  for (const { name, path, type } of all)
    await files.put(keptKey(id, name, of), { path, type }).catch((error: unknown) => {
      if (!(error instanceof FileExists)) throw error;
    });
}

/** Takes away everything that there is of a file, or only what we have made of it. */
export async function removeKept(
  id: string,
  files: Pick<FileStore, 'list' | 'remove'>,
  { isSealed = false } = {},
): Promise<void> {
  if (!isSealed) await files.remove(keptKey(id, 'original'));
  for await (const key of files.list(folderOf(id))) await files.remove(key);
}

/** The same for a file whose row is gone. If it is kept for the police, its original stays where it is. */
export async function removeGone(
  id: string,
  {
    database,
    files,
  }: { readonly database: Pick<Database, 'withSystem'>; readonly files: FileStore },
): Promise<void> {
  const seals = await database.withSystem('Look whether a file is kept for the police', (tx) =>
    tx.itemSeal.count({ where: { files: { has: id } } }),
  );
  await removeKept(id, files, { isSealed: seals > 0 });
}

interface Measured {
  readonly width: number | null;
  readonly height: number | null;
  readonly seconds: number | null;
}

/** Which copies there are of a file that is ready, by what we have measured of it, the smallest first. */
export function viewsOf({ width, height, seconds }: Measured): readonly KeptName[] {
  return [
    ...(width !== null && height !== null ? copiesOf({ width, height }) : []).map(
      ({ name }) => name,
    ),
    ...(seconds !== null ? (['sound'] as const) : []),
  ];
}

/** The copy to show where one of this name is asked for: that one, or the largest that there is. */
export function viewFor(file: Measured, wanted: KeptName): KeptName {
  let nearest = wanted;
  for (const name of viewsOf(file)) {
    nearest = name;
    if (name === wanted) break;
  }
  return nearest;
}
