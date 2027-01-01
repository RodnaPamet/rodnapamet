import {
  momentsFrom,
  placesFrom,
  type FileFault,
  type FileState,
  type HiddenPlace,
  type KeptName,
  type MutedMoment,
} from '@rodnapamet/domain';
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
  /** How many it has, if it is a book. Each of them can be seen like a picture. */
  readonly pages?: number;
  /** How long it is, if it is a recording. */
  readonly seconds?: number;
  /** How loud it is from its beginning to its end, if it is a recording: points from 0 to 255. */
  readonly wave?: number[];
  /** What nobody else shall see in it, if it is a picture. */
  readonly hidden: readonly HiddenPlace[];
  /** What nobody else shall hear in it, if it is a recording. */
  readonly muted: readonly MutedMoment[];
}

const SEEN = {
  ...{ id: true, type: true, size: true, state: true, fault: true },
  ...{ width: true, height: true, seconds: true, wave: true },
  ...{ hidden: true, muted: true, pages: true },
} as const;

type Seen = Omit<OwnFile, 'fault' | 'hidden' | 'muted' | 'pages' | 'seconds' | 'views' | 'wave'> & {
  readonly fault: FileFault | null;
  readonly hidden: readonly number[];
  readonly muted: readonly number[];
  readonly pages: number | null;
  readonly wave: Uint8Array | null;
} & Parameters<typeof viewsOf>[0];

const asSeen = ({
  id,
  type,
  size,
  state,
  fault,
  hidden,
  muted,
  pages,
  wave,
  ...measures
}: Seen): OwnFile => ({
  ...{ id, type, size, state },
  ...(fault && { fault }),
  ...(pages !== null && { pages }),
  ...(measures.seconds !== null && { seconds: measures.seconds }),
  ...(wave && { wave: [...wave] }),
  views: state === 'ready' ? [...viewsOf(measures), 'original'] : [],
  hidden: placesFrom(hidden),
  muted: momentsFrom(muted),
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
