import type { Copy } from '../converters/index.ts';
import { FileExists, type FileStore } from '../files.ts';

/** Where the copies of a file lie. Nobody can guess the number of a file, but that alone protects nothing. */
const folderOf = (id: string): string => `copies/${id}`;

/** The key of a copy in the storage. */
export const copyKey = (id: string, name: Copy['name']): string => `${folderOf(id)}/${name}`;

/** Puts copies in their place. Those of an earlier attempt that did not come to its end are just as good. */
export async function keepCopies(
  id: string,
  copies: readonly Copy[],
  files: Pick<FileStore, 'put'>,
): Promise<void> {
  for (const { name, path, type } of copies)
    await files.put(copyKey(id, name), { path, type }).catch((error: unknown) => {
      if (!(error instanceof FileExists)) throw error;
    });
}

/** Takes away the copies of a file that is not there any more. */
export async function removeCopies(
  id: string,
  files: Pick<FileStore, 'list' | 'remove'>,
): Promise<void> {
  for await (const key of files.list(folderOf(id))) await files.remove(key);
}
