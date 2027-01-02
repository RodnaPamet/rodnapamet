import {
  PAGES_WITH_NUMBERS,
  Refusal,
  REVIEWS_AT_ONCE,
  type ReviewedPage,
} from '@rodnapamet/contracts';
import {
  NOBODY,
  type Database,
  type ShownFile,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import {
  checksFor,
  may,
  type ReviewCheck,
  type ReviewName,
  type ReviewReason,
} from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { decisionsOf, type Decision } from '../archive/decisions.ts';
import { isStoodBehind } from '../archive/givers.ts';
import { interviewOf } from '../archive/interview.ts';
import { reasonsFor } from '../archive/reasons.ts';
import { linkFor, type FileLink } from '../archive/show.ts';
import { toldOf, type ToldItem } from '../archive/told.ts';
import { isInWork } from '../archive/work.ts';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import type { StaffTools } from '../staff.ts';
import { textNow } from '../texts/page.ts';
import { findTaken, notBefore } from './item.ts';
import { takedownFor, type TakedownInReview } from './takedown.ts';

type Told = 'consents' | 'covered' | 'facts' | 'files' | 'interview' | 'mentions' | 'places';

/** All that whoever reviews an item has to know. */
export interface ReviewedItem extends Pick<ToldItem, Told> {
  readonly until: Date;
  readonly sentAt: Date;
  /** Our programs are still at one of its files, so nobody can decide yet. */
  readonly isInWork: boolean;
  /** Since when nobody sees it any more, and why one of us has taken it down. */
  readonly hiddenAt: Date | null;
  readonly takedown: TakedownInReview | null;
  readonly reasons: readonly ReviewReason[];
  readonly checks: readonly ReviewCheck[];
  readonly notBefore: Date | null;
  readonly member: string | null;
  /** Whoever has brought it has left us: it cannot be sent back to anybody. */
  readonly hasLeft: boolean;
  readonly given: { readonly isAgreed: boolean } | null;
  readonly numbers: readonly PageOfFile[];
  readonly decisions: readonly Decision[];
}

interface PageOfFile {
  readonly file: string;
  readonly page: number;
}

/** Opens an item that this member of our team has taken. They read all of it, also the names of people who may be alive. */
export const openReview = (
  who: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<ReviewedItem> =>
  database.withSystem('Open an item to review it', async (tx) => {
    const now = clock.now();
    const item = await findTaken(tx, who, id, now);
    const { memberId, watched, sentAt, hiddenAt, until, standing } = item;
    const content = await contentOf(tx, { id });
    if (!content) throw new Refusal('not_found');
    const people = { id, contributor: memberId, reviewer: who.member.id };
    const { facts, places, files, mentions, consents, interview, giver, covered } = await toldOf(
      ...([tx, who.member, people, content, now] as const),
    );
    const reasons = await reasonsFor(tx, { id, memberId, watched, content }, now);
    return {
      ...{ until, sentAt, hiddenAt, reasons, checks: checksFor(facts.kind, reasons) },
      notBefore: notBefore(await interviewOf(tx, id)),
      takedown: await takedownFor(tx, who, id),
      member: may(standing, 'see_member') && memberId !== NOBODY ? memberId : null,
      hasLeft: memberId === NOBODY,
      given: giver === null ? null : { isAgreed: await isStoodBehind(tx, giver) },
      isInWork: await isInWork(tx, { id, kind: facts.kind }),
      ...{ facts, places, mentions, consents, interview, covered },
      // The original stays with the contributor: it can tell where somebody lives.
      files: files.map((file) => ({
        ...file,
        views: file.views.filter((name) => name !== 'original'),
      })),
      numbers: await numbersIn(tx, id),
      decisions: await decisionsOf(tx, id, REVIEWS_AT_ONCE),
    };
  });

async function numbersIn(tx: SystemTransaction, itemId: string): Promise<readonly PageOfFile[]> {
  const found = await tx.archiveText.findMany({
    where: { file: { itemId }, hidesNumber: true },
    orderBy: [{ file: { position: 'asc' } }, { page: 'asc' }],
    select: { fileId: true, page: true },
    take: PAGES_WITH_NUMBERS,
  });
  return found.map(({ fileId, page }) => ({ file: fileId, page }));
}

/** A file of an item in review, or one of its pages. */
export interface ReviewedPart {
  readonly id: string;
  readonly file: string;
  readonly name: ReviewName;
  readonly page?: number | undefined;
}

/**
 * The way to what everybody will see of it, without the hidden places. Only of a recording they get more: all of it, or
 * they would not hear how somebody agrees if that moment is muted.
 */
export async function wayToReviewed(
  who: SignedIn,
  { id, file, name, page = 1 }: ReviewedPart,
  {
    database,
    links,
    clock,
  }: {
    readonly database: Pick<Database, 'withSystem'>;
    readonly links: Links;
    readonly clock: Clock;
  },
): Promise<FileLink> {
  const shown = await database.withSystem('Look at a file of an item to review it', async (tx) => {
    await findTaken(tx, who, id, clock.now());
    return await fileIn(tx, id, { file, page });
  });
  const part = { id: file, page };
  return name === 'whole'
    ? linkFor(shown && { ...shown, muted: [] }, { ...part, name: 'sound' }, { links, clock })
    : linkFor(shown, { ...part, name }, { links, clock });
}

async function fileIn(
  tx: SystemTransaction,
  itemId: string,
  { file: id, page: number }: PageOfFile,
): Promise<ShownFile | undefined> {
  const file = await tx.archiveFile.findFirst({
    where: { id, itemId, state: 'ready' },
    select: { width: true, height: true, seconds: true, pages: true, hidden: true, muted: true },
  });
  if (!file) return undefined;
  if (file.pages === null) return number === 1 ? { ...file, isOwn: false } : undefined;
  const leaf = await tx.archivePage.findUnique({
    where: { fileId_number: { fileId: id, number } },
    select: { width: true, height: true },
  });
  return leaf ? { ...file, ...leaf, isOwn: false } : undefined;
}

export interface PageInReview extends PageOfFile {
  readonly id: string;
}

/** What is written on a page of an item in review, or said in ten minutes of a recording. */
export const readReviewed = (
  who: SignedIn,
  { id, file, page }: PageInReview,
  { database, clock }: StaffTools,
): Promise<ReviewedPage> =>
  database.withSystem('Read a page of an item to review it', async (tx) => {
    await findTaken(tx, who, id, clock.now());
    const isThere = (await tx.archiveFile.count({ where: { id: file, itemId: id } })) > 0;
    if (!isThere) throw new Refusal('not_found');
    const text = await textNow(tx, { file, page });
    return { text: text?.body ?? null, isChecked: text?.isChecked ?? false };
  });
