import { Refusal } from '@rodnapamet/contracts';
import { fileToShow, type Database, type ShownFile } from '@rodnapamet/db';
import type { KeptName, Viewer } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import { keptKey, viewsOf } from './kept.ts';

/**
 * How long an address in the storage works. Nobody can take it back, so this is also how long somebody can go on
 * looking after an item has been hidden or a file taken out.
 */
export const LINK_SECONDS = 5 * 60;

export interface FileLink {
  readonly address: string;
  /** From then on it does not work any more. */
  readonly until: string;
}

export interface ShownPart {
  readonly id: string;
  readonly name: KeptName;
  /** Of a book. Everything else has only a first one. */
  readonly page?: number | undefined;
}

/** A file, and which part of it somebody wants. */
export interface FileToLink {
  readonly file: ShownFile | undefined;
  readonly part: Required<ShownPart>;
}

/**
 * The way to a file, for whoever may see it at this moment: everybody if its item is published, and always the
 * member who has sent it. Only they get the original, because it tells more than its picture: ADR 0039. If they have
 * hidden places of a picture, or have muted moments of a recording, everybody gets the copies without them: ADR 0042
 * and 0053.
 */
export async function linkTo(
  viewer: Viewer,
  { id, name, page = 1 }: ShownPart,
  {
    database,
    links,
    clock,
  }: {
    readonly database: Pick<Database, 'withViewer'>;
    readonly links: Links;
    readonly clock: Clock;
  },
): Promise<FileLink> {
  const file = await database.withViewer(viewer, (tx) => fileToShow(tx, id, page));
  return linkFor(file, { id, name, page }, { links, clock });
}

/** The way to a part of a file that has been read, if there is such a part. */
export async function linkFor(
  file: ShownFile | undefined,
  { id, name, page }: Required<ShownPart>,
  {
    links,
    clock,
    seconds = LINK_SECONDS,
  }: { readonly links: Links; readonly clock: Clock; readonly seconds?: number },
): Promise<FileLink> {
  const isThere = name === 'original' ? file?.isOwn : file && viewsOf(file).includes(name);
  if (!isThere) throw new Refusal('not_found');
  const until = new Date(clock.now().getTime() + seconds * 1000);
  const asDownload = name === 'original';
  // A picture has no moments, and a recording has no places.
  const without = file && [...file.hidden, ...file.muted];
  const of = { without, page: file?.pages ? page : undefined };
  const address = await links.to(keptKey(id, name, of), { seconds, asDownload });
  return { address, until: until.toISOString() };
}
