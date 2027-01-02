import { PAGES_FOUND_AT_ONCE, Refusal } from '@rodnapamet/contracts';
import {
  filesToRead,
  fileToShow,
  fileWithPage,
  isForLibraries,
  itemToShow,
  mentionsToJudge,
  pagesToShow,
  pagesWithWords,
  pictureWithPage,
  picturesToShow,
  textToShow,
  type Database,
  type FileToRead,
  type PublishedFile,
  type PublishedItem,
  type PublishedPage,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  extractOf,
  FILES_OF,
  MOST_FILES,
  MOST_IN_MANIFEST,
  MOST_MENTIONS,
  MOST_SPEAKERS,
  periodOf,
  redactMentions,
  spokenExtractOf,
  VISITOR,
  wordsAsked,
  type ExtractPart,
  type ItemFacts,
  type ItemKind,
  type Mention,
  type PictureName,
  type ShownMention,
  type WordsAsked,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import { mentionIn } from './content.ts';
import { viewFor } from './kept.ts';
import { heardIn, type Heard } from './recordings.ts';
import { linkFor, type FileLink, type FileToLink } from './show.ts';

/** A picture of an item, which counts as one page, or a book, whose measures are those of its cover. */
export type PublicPicture = Pick<PublishedFile, 'first' | 'height' | 'width'> & {
  readonly pages: number;
};

/** What everybody can look at. A recording is for listening: see PublicRecording. */
export type PublicKind = Exclude<ItemKind, 'audio'>;

/** What is told of each item on its page. It is the same for everybody, also for its contributor. */
export interface PublicFacts
  extends Omit<PublishedItem, 'calendar' | 'edtf' | 'kind'>, Pick<ItemFacts, 'date'> {
  /** Those of whom everybody may read. Nothing says that there are others. */
  readonly mentions: readonly ShownMention[];
}

/** All that there is on the page of an item with pictures. */
export interface PublicItem extends PublicFacts {
  readonly kind: PublicKind;
  /** One after another, never without any. */
  readonly pictures: readonly PublicPicture[];
  /** Whether the programs of other libraries can show it too. Living people agreed only to the archive of the place. */
  readonly isForLibraries: boolean;
}

/** All that there is on the page of a recording. Those who speak in it are not among its mentions. */
export interface PublicRecording extends PublicFacts, Heard {
  readonly kind: 'audio';
}

export interface PageOfItem {
  readonly item: string;
  /** Counted through all the pictures and books of the item. */
  readonly number: number;
}

export interface TextOfPage {
  readonly text: string | null;
  /** Whether a program is still going to read it. */
  readonly isAwaited: boolean;
  /** Whether a program has written it. People may have put something right in it since. */
  readonly isByProgram: boolean;
  /** Whether somebody has compared all of it with the picture or the recording. If not, there can be mistakes in it. */
  readonly isChecked: boolean;
}

/** What somebody looks for in an item. */
export interface PagesAsked {
  readonly item: string;
  readonly typed: string;
  /** The last page of the answer before. */
  readonly after: number;
}

/** Where something is said in a recording. */
export interface MomentOfSound {
  /** Which part of the recording, from 1. */
  readonly part: number;
  readonly second: number;
}

export interface PageFound {
  readonly number: number;
  readonly extract: ExtractPart[];
  /** From where one hears it, if it is a recording. */
  readonly moment: MomentOfSound | null;
}

export interface PagesFound {
  /** On how many pages of the whole item all the words stand. */
  readonly count: number;
  readonly pages: PageFound[];
  /** After which page the rest comes, or nothing if this is all. */
  readonly next: number | null;
  /** Whether a program is still going to read some of it, so there may be more one day. */
  readonly isAwaited: boolean;
}

type Reading = Pick<Database, 'withViewer'>;

/** An item that is published and has pictures. */
const pictured = async (tx: ViewerTransaction, id: string) => {
  const item = await itemToShow(tx, id);
  if (!item) return undefined;
  const { kind, ...rest } = item;
  return kind === 'audio' ? undefined : { ...rest, kind };
};

/** Whether an item has a page at this moment. */
export const whetherPublic = (id: string, database: Reading): Promise<boolean> =>
  database.withViewer(VISITOR, async (tx) => (await itemToShow(tx, id)) !== undefined);

interface Opening {
  readonly database: Reading;
  readonly clock: Clock;
}

/** As openPublicItem(), for whoever reads more of it at the same moment. */
export async function openIn(
  tx: ViewerTransaction,
  id: string,
  clock: Clock,
): Promise<PublicItem | PublicRecording | undefined> {
  const found = await itemToShow(tx, id);
  if (!found) return undefined;
  const { edtf, calendar, kind, ...item } = found;
  const date = edtf === null ? null : { edtf, calendar };
  const when = date ? periodOf(date) : {};
  const today = dayInBulgaria(clock.now());
  const people = (await mentionsToJudge(tx, [id], MOST_MENTIONS + MOST_SPEAKERS)).map(mentionIn);
  const factsWith = (mentions: readonly Mention[]): PublicFacts => ({
    ...{ ...item, date },
    mentions: redactMentions(VISITOR, { contributor: null, when }, mentions, today),
  });
  if (kind === 'audio') {
    const heard = await heardIn(tx, id, { people, when, today });
    const others = people.filter(({ role }) => role !== 'speaks');
    return heard && { ...factsWith(others), ...heard, kind };
  }
  const pictures = await picturesToShow(tx, id, FILES_OF[kind].most);
  if (pictures.length === 0) return undefined;
  return {
    ...{ ...factsWith(people), kind },
    pictures: pictures.map(({ first, pages, width, height }) => ({
      first,
      pages: pages ?? 1,
      width,
      height,
    })),
    isForLibraries: await isForLibraries(tx, id),
  };
}

/** What everybody can see or hear of an item, or nothing if it is not published at this moment. */
export const openPublicItem = (
  id: string,
  { database, clock }: Opening,
): Promise<PublicItem | PublicRecording | undefined> =>
  database.withViewer(VISITOR, (tx) => openIn(tx, id, clock));

export interface ItemWithPages {
  readonly item: PublicItem;
  readonly pages: readonly PublishedPage[];
}

/**
 * The same with the size of each page, for the programs of other libraries. Nothing if it is not for them, or if it
 * has more pages than they get.
 */
export const openWithPages = (
  id: string,
  { database, clock }: Opening,
): Promise<ItemWithPages | undefined> =>
  database.withViewer(VISITOR, async (tx) => {
    const pages = await pagesToShow(tx, id, MOST_IN_MANIFEST + 1);
    if (pages.length === 0 || pages.length > MOST_IN_MANIFEST) return undefined;
    const item = await openIn(tx, id, clock);
    return item && item.kind !== 'audio' ? { item, pages } : undefined;
  });

/** The picture with a page. Whoever may not see it hears the same as if there were none. */
async function pictureOn(tx: ViewerTransaction, { item, number }: PageOfItem) {
  const isThere = await pictured(tx, item);
  const picture = isThere && (await pictureWithPage(tx, item, number));
  if (!picture) throw new Refusal('not_found');
  return { ...picture, page: number - picture.first + 1 };
}

/**
 * The way to the picture of a page. If it is so small that there is no copy of this name, the way to the largest one,
 * so that a page can ask without knowing how large each picture is.
 */
export async function wayToPage(
  asked: PictureOfPage,
  tools: { readonly database: Reading; readonly links: Links; readonly clock: Clock },
): Promise<FileLink> {
  const { file, part } = await tools.database.withViewer(VISITOR, (tx) => pictureIn(tx, asked));
  return linkFor(file, part, tools);
}

export type PictureOfPage = PageOfItem & { readonly name: PictureName };

/** The file with the picture of a page, for whoever this transaction belongs to. */
export async function pictureIn(
  tx: ViewerTransaction,
  { name, ...asked }: PictureOfPage,
): Promise<FileToLink> {
  const { file: id, page } = await pictureOn(tx, asked);
  const file = await fileToShow(tx, id, page);
  return { file, part: { id, page, name: file ? viewFor(file, name) : name } };
}

/** What is written on a page, or said in ten minutes of a recording, with the corrections of people. */
export const textOnPage = (asked: PageOfItem, database: Reading): Promise<TextOfPage> =>
  database.withViewer(VISITOR, async (tx) => {
    const found = await fileWithPage(tx, asked.item, asked.number);
    if (!found) throw new Refusal('not_found');
    const { file, first, reading } = found;
    const text = await textToShow(tx, file, asked.number - first + 1);
    return {
      text: text?.body ?? null,
      isAwaited: text === undefined && reading === 'asked',
      isByProgram: text !== undefined && reading !== null,
      isChecked: text?.isChecked === true,
    };
  });

/** The pages of an item with all the words that somebody typed, in the order of the book. */
export const pagesWith = (
  { item: id, typed, after }: PagesAsked,
  database: Reading,
): Promise<PagesFound> =>
  database.withViewer(VISITOR, async (tx) => {
    const files = await filesToRead(tx, id, MOST_FILES);
    if (files.length === 0) throw new Refusal('not_found');
    const words = wordsAsked(typed);
    const isAwaited = files.some(({ reading }) => reading === 'asked');
    // Without a word there is nothing to look for, and all pages would be found.
    if (words.length === 0) return { count: 0, pages: [], next: null, isAwaited };
    // One more than we tell of, to know whether there are more.
    const found = await pagesWithWords(tx, {
      item: id,
      words,
      after,
      most: PAGES_FOUND_AT_ONCE + 1,
    });
    const pages = found.pages.slice(0, PAGES_FOUND_AT_ONCE);
    return {
      count: found.count,
      pages: pages.map((page) => foundOn(page, files, words)),
      next: found.pages.length > pages.length ? (pages.at(-1)?.number ?? null) : null,
      isAwaited,
    };
  });

/** What somebody reads of a page on which their words stand. */
function foundOn(
  { number, body }: { readonly number: number; readonly body: string },
  files: readonly FileToRead[],
  words: WordsAsked,
): PageFound {
  const file = files.findLast(({ first }) => first <= number);
  if (!file || file.seconds === null)
    return { number, extract: [...extractOf(body, words)], moment: null };
  const { part, first, pages } = file;
  const { second, extract } = spokenExtractOf(body, number - first + 1, pages, words);
  return { number, extract: [...extract], moment: { part, second } };
}
