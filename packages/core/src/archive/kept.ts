import { createHash } from 'node:crypto';
import { copiesOf, type KeptName } from '@rodnapamet/domain';
import { FileExists, type FileStore, type WaitingFile } from '../files.ts';

export interface Kept extends WaitingFile {
  readonly name: KeptName;
}

const folderOf = (id: string): string => `copies/${id}`;

/**
 * Where it lies in the storage. The originals have a folder of their own, because the storage keeps what was
 * deleted there for some weeks: docs/adr/0040. Copies can be made again. Those that hide some places of a picture
 * have a key that says which ones, so nobody can get others in their place: docs/adr/0042.
 */
export function keptKey(id: string, name: KeptName, hidden: readonly number[] = []): string {
  if (name === 'original') return `originals/${id}`;
  if (hidden.length === 0) return `${folderOf(id)}/${name}`;
  return `${folderOf(id)}/${createHash('sha256').update(hidden.join()).digest('hex')}/${name}`;
}

/** Brings files to where they stay. Those of an earlier attempt that did not come to its end are just as good. */
export async function keep(
  id: string,
  all: readonly Kept[],
  files: Pick<FileStore, 'put'>,
  hidden: readonly number[] = [],
): Promise<void> {
  for (const { name, path, type } of all)
    await files.put(keptKey(id, name, hidden), { path, type }).catch((error: unknown) => {
      if (!(error instanceof FileExists)) throw error;
    });
}

/** Takes away everything that there is of a file. */
export async function removeKept(
  id: string,
  files: Pick<FileStore, 'list' | 'remove'>,
): Promise<void> {
  await files.remove(keptKey(id, 'original'));
  for await (const key of files.list(folderOf(id))) await files.remove(key);
}

/** Which copies there are of a file that is ready, by what we have measured of it. */
export function viewsOf({
  width,
  height,
  seconds,
}: {
  readonly width: number | null;
  readonly height: number | null;
  readonly seconds: number | null;
}): readonly KeptName[] {
  return [
    ...(width !== null && height !== null ? copiesOf({ width, height }) : []).map(
      ({ name }) => name,
    ),
    ...(seconds !== null ? (['sound'] as const) : []),
  ];
}
