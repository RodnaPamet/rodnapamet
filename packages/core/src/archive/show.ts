import { Refusal } from '@rodnapamet/contracts';
import { fileToShow, type Database } from '@rodnapamet/db';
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

/**
 * The way to a file, for whoever may see it at this moment: everybody if its item is published, and always the
 * member who has sent it. Only they get the original, because it tells more than its picture: ADR 0039. If they have
 * hidden places of a picture, everybody gets the copies without them: ADR 0042.
 */
export async function linkTo(
  viewer: Viewer,
  { id, name }: { readonly id: string; readonly name: KeptName },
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
  const file = await database.withViewer(viewer, (tx) => fileToShow(tx, id));
  const isThere = name === 'original' ? file?.isOwn : file && viewsOf(file).includes(name);
  if (!isThere) throw new Refusal('not_found');
  const until = new Date(clock.now().getTime() + LINK_SECONDS * 1000);
  const asDownload = name === 'original';
  const address = await links.to(keptKey(id, name, file?.hidden), {
    seconds: LINK_SECONDS,
    asDownload,
  });
  return { address, until: until.toISOString() };
}
