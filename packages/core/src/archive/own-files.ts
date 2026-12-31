import type { FileFault, FileState, KeptName } from '@rodnapamet/domain';
import { viewsOf } from './kept.ts';
import type { ItemTables } from './move.ts';

/** A file as the member sees it who has sent it. */
export interface OwnFile {
  readonly id: string;
  readonly type: string;
  readonly size: number;
  readonly state: FileState;
  /** Why we could not take it. */
  readonly fault?: FileFault;
  /** Under which names linkTo() leads to it. */
  readonly views: readonly KeptName[];
}

const SEEN = {
  ...{ id: true, type: true, size: true, state: true, fault: true },
  ...{ width: true, height: true, seconds: true },
} as const;

type Seen = Omit<OwnFile, 'fault' | 'views'> & {
  readonly fault: FileFault | null;
} & Parameters<typeof viewsOf>[0];

const asSeen = ({ id, type, size, state, fault, ...measures }: Seen): OwnFile => ({
  ...{ id, type, size, state },
  ...(fault && { fault }),
  views: state === 'ready' ? [...viewsOf(measures), 'original'] : [],
});

/** The files of an item in their order. "most": of how many somebody wants to know. */
export async function ownFilesOf(
  tx: Pick<ItemTables, 'archiveFile'>,
  itemId: string,
  most: number,
): Promise<readonly OwnFile[]> {
  const files = await tx.archiveFile.findMany({
    where: { itemId },
    orderBy: { position: 'asc' },
    select: SEEN,
    take: most,
  });
  return files.map(asSeen);
}

/** The first file of each of these items, if it has any. */
export async function firstFilesOf(
  tx: Pick<ItemTables, 'archiveFile'>,
  items: readonly string[],
): Promise<ReadonlyMap<string, OwnFile>> {
  const files = await tx.archiveFile.findMany({
    where: { itemId: { in: [...items] } },
    distinct: ['itemId'],
    orderBy: [{ itemId: 'asc' }, { position: 'asc' }],
    select: { ...SEEN, itemId: true },
    take: items.length,
  });
  return new Map(files.map(({ itemId, ...file }) => [itemId, asSeen(file)]));
}
