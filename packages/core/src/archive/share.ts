import { randomUUID } from 'node:crypto';
import { Refusal, type PlaceOfPage } from '@rodnapamet/contracts';
import {
  behindLink,
  countView,
  linksTo,
  mayBeGiven,
  type Database,
  type LinkMade,
} from '@rodnapamet/db';
import {
  MOST_PRIVATE_LINKS,
  PRIVATE_LINK_DAYS,
  type Member,
  type Viewer,
} from '@rodnapamet/domain';
import { hashOfToken, newSessionToken } from '../accounts/tokens.ts';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import type { ArchiveTools } from './own.ts';
import {
  openIn,
  pictureIn,
  type PictureOfPage,
  type PublicItem,
  type PublicRecording,
} from './published.ts';
import { soundIn, type PartOfRecording } from './recordings.ts';
import { linkFor, type FileLink, type FileToLink } from './show.ts';
import { placesOf } from './told.ts';

const DAY = 24 * 60 * 60 * 1000;

/**
 * How long an address in the storage works that somebody gets through a private link. It is the only thing that goes on
 * for a moment after the contributor has taken the link back.
 */
export const PRIVATE_SECONDS = 60;

export interface NewLink {
  readonly id: string;
  /** What only the address knows. We keep nothing from which it could be found out. */
  readonly token: string;
  readonly endsAt: string;
}

/**
 * Makes a link by which one other member can look at an item that has a title and is not public yet. Not if our team has
 * sent it back or hidden it, or if somebody in it has changed their mind: then nobody else sees it before our team has
 * looked again.
 */
export const shareItem = (
  member: Member,
  id: string,
  { database, clock }: ArchiveTools,
): Promise<NewLink> =>
  database.withViewer(member, async (tx) => {
    const item = await tx.archiveItem.findFirst({
      where: { id, memberId: member.id, state: { not: 'removed' } },
      select: { id: true },
    });
    if (!item) throw new Refusal('not_found');
    if (!(await mayBeGiven(tx, id))) throw new Refusal('conflict');
    const now = clock.now();
    await tx.itemLink.deleteMany({
      where: { itemId: id, openedAt: null, endsAt: { lte: now } },
    });
    const made = await tx.itemLink.count({ where: { itemId: id } });
    if (made >= MOST_PRIVATE_LINKS) throw new Refusal('rate_limited');
    const link = { id: randomUUID(), endsAt: new Date(now.getTime() + PRIVATE_LINK_DAYS * DAY) };
    const token = newSessionToken();
    await tx.itemLink.createMany({
      data: {
        ...{ ...link, itemId: id, memberId: member.id, madeAt: now },
        hash: Uint8Array.from(hashOfToken(token)),
      },
    });
    return { id: link.id, token, endsAt: link.endsAt.toISOString() };
  });

/** The links to an item that work or can still be opened, the last one first. */
export const listLinks = (
  member: Member,
  id: string,
  { database, clock }: ArchiveTools,
): Promise<readonly LinkMade[]> =>
  database.withViewer(member, async (tx) => {
    const where = { id, memberId: member.id, state: { not: 'removed' as const } };
    if ((await tx.archiveItem.count({ where })) === 0) throw new Refusal('not_found');
    const made = await linksTo(tx, id, 2 * MOST_PRIVATE_LINKS);
    return made.filter(({ openedAt, endsAt }) => openedAt !== null || endsAt > clock.now());
  });

/** Takes a link back. From this moment nobody gets in by it. */
export const withdrawLink = (
  member: Member,
  { item: itemId, link: id }: { readonly item: string; readonly link: string },
  { database }: Pick<ArchiveTools, 'database'>,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const { count } = await tx.itemLink.deleteMany({ where: { id, itemId, memberId: member.id } });
    if (count === 0) throw new Refusal('not_found');
  });

interface OpeningTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * Opens a link for a member, who keeps it from then on. Whoever comes after them hears the same as somebody who has made
 * the address up, and as somebody whose link has ended or has been taken back. Answers the number of the link, which
 * is worth nothing to anybody else.
 */
export const openLink = (
  member: Member,
  token: string,
  { database, clock }: OpeningTools,
): Promise<string> =>
  database.withSystem('Opens a private link for whoever has its address', async (tx) => {
    const now = clock.now();
    const hash = Uint8Array.from(hashOfToken(token));
    // Two who open it at the same moment wait for each other here, and only the first of them finds it unopened.
    await tx.itemLink.updateMany({
      where: { hash, openedBy: null, endsAt: { gt: now }, memberId: { not: member.id } },
      data: { openedBy: member.id, openedAt: now },
    });
    const link = await tx.itemLink.findFirst({
      where: { hash, OR: [{ openedBy: member.id }, { memberId: member.id }] },
      select: { id: true, memberId: true },
    });
    if (!link) throw new Refusal('not_found');
    // Their own item is on their own page.
    if (link.memberId === member.id) throw new Refusal('conflict');
    return link.id;
  });

/** What somebody sees through a private link: an item, or only where it is if everybody can see it by now. */
export type SharedItem =
  | { readonly id: string; readonly isPublic: true }
  | {
      readonly isPublic: false;
      readonly item: PublicItem | PublicRecording;
      readonly places: readonly PlaceOfPage[];
      /** Where those are from who speak in it, as far as everybody may know. */
      readonly homes: readonly PlaceOfPage[];
    };

/** Looks at an item through a link that this member has opened. It is shown as everybody would see it if it were public. */
export const lookThrough = (
  member: Member,
  link: string,
  { database, clock }: ArchiveTools,
): Promise<SharedItem> =>
  database.withViewer(member, async (tx) => {
    const found = await behindLink(tx, link);
    if (found?.isPublic) return { id: found.item, isPublic: true };
    const item = found && (await openIn(tx, found.item, clock));
    if (!item) throw new Refusal('not_found');
    const speakers = item.kind === 'audio' ? item.speakers : [];
    const homes = speakers.flatMap(({ settlement }) => settlement ?? []);
    return {
      ...{ isPublic: false, item },
      places: await placesOf(tx, item.settlements),
      homes: await placesOf(tx, homes),
    };
  });

interface FileTools extends ArchiveTools {
  readonly links: Links;
}

/** The way to the picture of a page through a private link, see wayToPage(). */
export const wayToSharedPage = (
  member: Member,
  { link, ...asked }: Omit<PictureOfPage, 'item'> & { readonly link: string },
  tools: FileTools,
): Promise<FileLink> =>
  wayThrough(member, link, tools, (tx, item) => pictureIn(tx, { ...asked, item }));

/** The way to the sound of a part through a private link, see wayToSound(). */
export const wayToSharedSound = (
  member: Member,
  { link, number }: Omit<PartOfRecording, 'item'> & { readonly link: string },
  tools: FileTools,
): Promise<FileLink> =>
  wayThrough(member, link, tools, (tx, item) => soundIn(tx, { number, item }));

async function wayThrough(
  member: Member,
  link: string,
  { database, links, clock }: FileTools,
  find: (tx: Parameters<typeof pictureIn>[0], item: string) => Promise<FileToLink>,
): Promise<FileLink> {
  const { file, part } = await database.withViewer(member, async (tx) => {
    const found = await behindLink(tx, link);
    if (!found) throw new Refusal('not_found');
    return find(tx, found.item);
  });
  return linkFor(file, part, { links, clock, seconds: PRIVATE_SECONDS });
}

/** Counts a visit to an item. Nobody hears whether it did, because that would tell whose it is or whether it is there. */
export const countVisit = (
  viewer: Viewer,
  id: string,
  { database }: Pick<ArchiveTools, 'database'>,
): Promise<void> => database.withViewer(viewer, (tx) => countView(tx, id));
