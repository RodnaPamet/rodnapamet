import { Refusal, type WaitingTextCorrections } from '@rodnapamet/contracts';
import { lockTexts, pictureWithPage, type SystemTransaction } from '@rodnapamet/db';
import {
  dayInBulgaria,
  isCorrectedFreely,
  may,
  MOST_READ,
  textWith,
  wordsToFind,
  type Extent,
  type Standing,
  type TextChange,
} from '@rodnapamet/domain';
import type { PageOfItem } from '../archive/published.ts';
import { contentOf } from '../archive/content.ts';
import { mayDecide } from '../corrections/page.ts';

/** A page of a file. */
export interface PageOfFile {
  readonly file: string;
  /** Counted in this file. */
  readonly page: number;
}

/** A page of an item that everybody can see. */
export interface FoundPage extends PageOfFile {
  readonly item: { readonly id: string; readonly title: string };
  readonly language: string | null;
  /** The places that the item is about. */
  readonly settlements: readonly string[];
  /** Of the picture, or of the first page of a book. */
  readonly size: Extent;
}

/** A text as it was at some time. */
export interface TextVersion {
  /** The first one is what a program has read. */
  readonly number: number;
  readonly body: string;
  /** Whether somebody has compared all of it with the picture. */
  readonly isChecked: boolean;
}

/** What has to be read of an item to say which one it is, and who may decide about it. */
export const ITEM = {
  ...{ id: true, state: true, title: true },
  settlements: { select: { settlement: true }, orderBy: { settlement: 'asc' } },
} as const;

/** Only of what everybody can see: until then the contributor and our team read what is written on it. */
export async function mustFindPage(
  tx: SystemTransaction,
  { item: id, number }: PageOfItem,
): Promise<FoundPage> {
  const picture = await pictureWithPage(tx, id, number);
  const select = { ...ITEM, language: true };
  const item = picture && (await tx.archiveItem.findUnique({ where: { id }, select }));
  if (!picture || !item) throw new Refusal('not_found');
  const { file, first, width, height } = picture;
  return {
    ...{ file, page: number - first + 1, size: { width, height } },
    ...{ item: { id, title: item.title ?? '' }, language: item.language },
    settlements: item.settlements.map(({ settlement }) => settlement),
  };
}

/** Holds a page, so that of two who change its text one waits for the other. */
export async function holdPage(tx: SystemTransaction, asked: PageOfItem): Promise<FoundPage> {
  const page = await mustFindPage(tx, asked);
  await lockTexts(tx, page.file);
  return page;
}

/** The text as it was in a version. Nothing if there is none. */
export async function textAt(
  tx: SystemTransaction,
  { file: fileId, page }: PageOfFile,
  number: number,
): Promise<TextVersion | undefined> {
  if (number === 1) {
    const text = await tx.archiveText.findUnique({
      where: { fileId_page: { fileId, page } },
      select: { body: true },
    });
    return text ? { ...text, number, isChecked: false } : undefined;
  }
  const version = await tx.textVersion.findUnique({
    where: { fileId_page_number: { fileId, page, number } },
    select: VERSION,
  });
  return version ?? undefined;
}
const VERSION = { number: true, body: true, isChecked: true } as const;

/** The text as it is now. Nothing if no program has read the page. */
export async function textNow(
  tx: SystemTransaction,
  at: PageOfFile,
): Promise<TextVersion | undefined> {
  const { file: fileId, page } = at;
  const last = await tx.textVersion.findFirst({
    where: { fileId, page },
    select: VERSION,
    orderBy: { number: 'desc' },
  });
  return last ?? (await textAt(tx, at, 1));
}

export async function mustHaveText(tx: SystemTransaction, at: PageOfFile): Promise<TextVersion> {
  const text = await textNow(tx, at);
  if (!text) throw new Refusal('not_found');
  return text;
}

/** Makes this the text of the page, and gives the number of the version that says so. */
export async function rewriteText(
  tx: SystemTransaction,
  { file: fileId, page }: PageOfFile,
  current: TextVersion,
  next: {
    readonly body: string;
    readonly isChecked: boolean;
    readonly restored?: number;
    readonly now: Date;
  },
): Promise<number> {
  const { now, ...text } = next;
  if (text.body === current.body && text.isChecked === current.isChecked) return current.number;
  const number = current.number + 1;
  const words = wordsToFind(text.body);
  await tx.textVersion.createMany({ data: { fileId, page, number, ...text, words, madeAt: now } });
  return number;
}

/** A text with what two people have changed in it. Undefined if that does not go together, or not on one page. */
export function merged(
  text: string,
  ...people: readonly (readonly TextChange[])[]
): string | undefined {
  const both = textWith(text, ...people);
  return both !== undefined && both.length <= MOST_READ ? both : undefined;
}

/** Only correctText writes them, so they are what it has written. */
export const changesIn = (written: unknown) => written as readonly TextChange[];
export const changesInAnswer = (written: unknown) => written as ChangesInAnswer;
type ChangesInAnswer = WaitingTextCorrections['corrections'][number]['changes'];

/** Whether somebody may decide about corrections of an item: for one of its places, or for all of them. */
export const mayDecideOn = (who: Standing | undefined, settlements: readonly string[]): boolean =>
  may(who, 'decide_correction', null) ||
  settlements.some((settlement) => mayDecide(who, settlement));

/**
 * Whether what somebody corrects takes effect at once. For those whom we trust it does, but not where one of us has
 * to look at a new item as well (decision D4).
 */
export async function takesEffect(
  tx: SystemTransaction,
  who: Standing | undefined,
  { item: { id }, file: fileId, settlements }: FoundPage,
  now: Date,
): Promise<boolean> {
  if (mayDecideOn(who, settlements)) return true;
  if (!may(who, 'publish_unreviewed')) return false;
  const content = await contentOf(tx, { id });
  const item = await tx.archiveItem.findUnique({ where: { id }, select: { watched: true } });
  if (!content || !item) return false;
  const { kind, rights, showsLiving } = content.facts;
  return isCorrectedFreely(
    {
      ...{ kind, rights, showsLiving, when: content.when, mentions: content.mentions },
      isWatched: item.watched,
      holdsNumber: (await tx.archiveText.count({ where: { fileId, hidesNumber: true } })) > 0,
    },
    dayInBulgaria(now),
  );
}
