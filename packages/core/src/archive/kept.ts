import { copiesOf, type KeptName } from '@rodnapamet/domain';
import { FileExists, type FileStore, type WaitingFile } from '../files.ts';

export interface Kept extends WaitingFile {
  readonly name: KeptName;
}

const folderOf = (id: string): string => `copies/${id}`;

/**
 * Where it lies in the storage. The originals have a folder of their own, because the storage keeps what was
 * deleted there for some weeks: docs/adr/0040. Copies can be made again.
 */
export const keptKey = (id: string, name: KeptName): string =>
  name === 'original' ? `originals/${id}` : `${folderOf(id)}/${name}`;

/** Brings files to where they stay. Those of an earlier attempt that did not come to its end are just as good. */
export async function keep(
  id: string,
  all: readonly Kept[],
  files: Pick<FileStore, 'put'>,
): Promise<void> {
  for (const { name, path, type } of all)
    await files.put(keptKey(id, name), { path, type }).catch((error: unknown) => {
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
