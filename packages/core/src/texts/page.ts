import { Refusal, type WaitingTextCorrections } from '@rodnapamet/contracts';
import {
  fileWithPage,
  filesToRead,
  lockTexts,
  type FileToRead,
  type SystemTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  isCorrectedFreely,
  may,
  MOST_FILES,
  MOST_READ,
  pagesOfSound,
  secondsOfPage,
  spokenWords,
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

/** Where in a recording one hears something, in seconds. */
export interface PartOfSound {
  /** Which of the files of the item it is, from 1. */
  readonly part: number;
  /** How long all of this file is. */
  readonly seconds: number;
  readonly from: number;
  readonly to: number;
}

/** A page of an item that everybody can see. */
export interface FoundPage extends PageOfFile {
  readonly item: { readonly id: string; readonly title: string };
  readonly language: string | null;
  /** The places that the item is about. */
  readonly settlements: readonly string[];
  /** Of the picture, or of the first page of a book. Nothing of a recording. */
  readonly size: Extent | null;
  /** Where one hears what stands on the page. Nothing if it is not of a recording. */
  readonly sound: PartOfSound | null;
}

/** A text as it was at some time. */
export interface TextVersion {
  /** The first one is what a program has read, or what the contributor has written down of a recording. */
  readonly number: number;
  readonly body: string;
  /** Whether somebody has compared all of it with the picture or with the recording. */
  readonly isChecked: boolean;
}

/** What has to be read of an item to say which one it is, and who may decide about it. */
export const ITEM = {
  ...{ id: true, state: true, title: true },
  settlements: { select: { settlement: true }, orderBy: { settlement: 'asc' } },
} as const;

/** The number of a page in the whole item, and where one hears it if that is a recording. */
export async function placeIn(
  tx: SystemTransaction,
  item: string,
  { file, page }: PageOfFile,
): Promise<{ readonly number: number; readonly sound: PartOfSound | null }> {
  const files = await filesToRead(tx, item, MOST_FILES);
  const found = files.find((each) => each.file === file);
  return { number: (found?.first ?? 1) + page - 1, sound: found ? soundOf(found, page) : null };
}

/** Only of what everybody can see: until then the contributor and our team read what is written on it. */
export async function mustFindPage(
  tx: SystemTransaction,
  { item: id, number }: PageOfItem,
): Promise<FoundPage> {
  const found = await fileWithPage(tx, id, number);
  const select = { ...ITEM, language: true };
  const item = found && (await tx.archiveItem.findUnique({ where: { id }, select }));
  if (!found || !item) throw new Refusal('not_found');
  const { file, first, width, height } = found;
  const page = number - first + 1;
  return {
    ...{ file, page },
    size: width === null || height === null ? null : { width, height },
    sound: soundOf(found, page),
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

/** Where one hears what stands on a page of a recording. Nothing if the file is something else. */
export function soundOf(
  { part, pages, seconds }: Pick<FileToRead, 'part' | 'pages' | 'seconds'>,
  page: number,
): PartOfSound | null {
  if (seconds === null) return null;
  const [from, to] = secondsOfPage(page, pages);
  return { part, seconds, from, to: Math.min(to, seconds) };
}

/** The text as it is now. Nothing if nobody has read the page yet. */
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
  const file = await tx.archiveFile.findUnique({
    where: { id: fileId },
    select: { seconds: true },
  });
  const seconds = file?.seconds ?? null;
  const words =
    seconds === null ? wordsToFind(text.body) : spokenWords(text.body, page, pagesOfSound(seconds));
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
