import { PAGES_FOUND_AT_ONCE, Refusal } from '@rodnapamet/contracts';
import {
  fileToShow,
  isForLibraries,
  itemToShow,
  mentionsToJudge,
  pagesToShow,
  pagesWithWords,
  pictureWithPage,
  picturesToShow,
  textToShow,
  type Database,
  type PublishedFile,
  type PublishedItem,
  type PublishedPage,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  extractOf,
  FILES_OF,
  MOST_IN_MANIFEST,
  MOST_MENTIONS,
  periodOf,
  redactMentions,
  VISITOR,
  wordsAsked,
  type ExtractPart,
  type ItemFacts,
  type ItemKind,
  type PictureName,
  type ShownMention,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import { mentionIn } from './content.ts';
import { viewFor } from './kept.ts';
import { linkFor, type FileLink } from './show.ts';

/** A picture of an item, which counts as one page, or a book, whose measures are those of its cover. */
export type PublicPicture = Pick<PublishedFile, 'first' | 'height' | 'width'> & {
  readonly pages: number;
};

/** Recordings have no page yet: they need a consent of their own, see step 5.6. */
export type PublicKind = Exclude<ItemKind, 'audio'>;

/** All that there is on the page of an item. It is the same for everybody, also for its contributor. */
export interface PublicItem
  extends Omit<PublishedItem, 'calendar' | 'edtf' | 'kind'>, Pick<ItemFacts, 'date'> {
  readonly kind: PublicKind;
  /** Those of whom everybody may read. Nothing says that there are others. */
  readonly mentions: readonly ShownMention[];
  /** One after another, never without any. */
  readonly pictures: readonly PublicPicture[];
  /** Whether the programs of other libraries can show it too. Living people agreed only to the archive of the place. */
  readonly isForLibraries: boolean;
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
  /** Whether somebody has compared all of it with the picture. If not, there can be mistakes in it. */
  readonly isChecked: boolean;
}

/** What somebody looks for in an item. */
export interface PagesAsked {
  readonly item: string;
  readonly typed: string;
  /** The last page of the answer before. */
  readonly after: number;
}

export interface PagesFound {
  /** On how many pages of the whole item all the words stand. */
  readonly count: number;
  readonly pages: { readonly number: number; readonly extract: ExtractPart[] }[];
  /** After which page the rest comes, or nothing if this is all. */
  readonly next: number | null;
  /** Whether a program is still going to read some of it, so there may be more one day. */
  readonly isAwaited: boolean;
}

type Reading = Pick<Database, 'withViewer'>;

const publishedItem = async (tx: ViewerTransaction, id: string) => {
  const item = await itemToShow(tx, id);
  if (!item) return undefined;
  const { kind, ...rest } = item;
  return kind === 'audio' ? undefined : { ...rest, kind };
};

/** Whether an item has a page at this moment. */
export const whetherPublic = (id: string, database: Reading): Promise<boolean> =>
  database.withViewer(VISITOR, async (tx) => (await publishedItem(tx, id)) !== undefined);

interface Opening {
  readonly database: Reading;
  readonly clock: Clock;
}

async function openIn(
  tx: ViewerTransaction,
  id: string,
  clock: Clock,
): Promise<PublicItem | undefined> {
  const found = await publishedItem(tx, id);
  if (!found) return undefined;
  const { edtf, calendar, ...item } = found;
  const date = edtf === null ? null : { edtf, calendar };
  const mentions = await mentionsToJudge(tx, id, MOST_MENTIONS);
  const pictures = await picturesToShow(tx, id, FILES_OF[item.kind].most);
  if (pictures.length === 0) return undefined;
  return {
    ...{ ...item, date },
    mentions: redactMentions(
      VISITOR,
      { contributor: null, when: date ? periodOf(date) : {} },
      mentions.map(mentionIn),
      dayInBulgaria(clock.now()),
    ),
    pictures: pictures.map(({ first, pages, width, height }) => ({
      first,
      pages: pages ?? 1,
      width,
      height,
    })),
    isForLibraries: await isForLibraries(tx, id),
  };
}

/** What everybody can see of an item, or nothing if it is not published at this moment. */
export const openPublicItem = (
  id: string,
  { database, clock }: Opening,
): Promise<PublicItem | undefined> => database.withViewer(VISITOR, (tx) => openIn(tx, id, clock));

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
    return item && { item, pages };
  });

/** The picture with a page. Whoever may not see it hears the same as if there were none. */
async function pictureOn(tx: ViewerTransaction, { item, number }: PageOfItem) {
  const isThere = await publishedItem(tx, item);
  const picture = isThere && (await pictureWithPage(tx, item, number));
  if (!picture) throw new Refusal('not_found');
  return { ...picture, page: number - picture.first + 1 };
}

/**
 * The way to the picture of a page. If it is so small that there is no copy of this name, the way to the largest one,
 * so that a page can ask without knowing how large each picture is.
 */
export async function wayToPage(
  { name, ...page }: PageOfItem & { readonly name: PictureName },
  tools: { readonly database: Reading; readonly links: Links; readonly clock: Clock },
): Promise<FileLink> {
  const picture = await tools.database.withViewer(VISITOR, async (tx) => {
    const { file: id, page: inFile } = await pictureOn(tx, page);
    const file = await fileToShow(tx, id, inFile);
    return { id, page: inFile, file };
  });
  const { id, file } = picture;
  return linkFor(file, { id, page: picture.page, name: file ? viewFor(file, name) : name }, tools);
}

/** What is written on a page: what a program has read, with the corrections of people. */
export const textOnPage = (asked: PageOfItem, database: Reading): Promise<TextOfPage> =>
  database.withViewer(VISITOR, async (tx) => {
    const { file, page, reading } = await pictureOn(tx, asked);
    const text = await textToShow(tx, file, page);
    return {
      text: text?.body ?? null,
      isAwaited: text === undefined && reading === 'asked',
      isChecked: text?.isChecked === true,
    };
  });

/** The pages of an item with all the words that somebody typed, in the order of the book. */
export const pagesWith = (
  { item: id, typed, after }: PagesAsked,
  database: Reading,
): Promise<PagesFound> =>
  database.withViewer(VISITOR, async (tx) => {
    const item = await publishedItem(tx, id);
    if (!item) throw new Refusal('not_found');
    const words = wordsAsked(typed);
    const pictures = await picturesToShow(tx, id, FILES_OF[item.kind].most);
    const isAwaited = pictures.some(({ reading }) => reading === 'asked');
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
      pages: pages.map(({ number, body }) => ({ number, extract: [...extractOf(body, words)] })),
      next: found.pages.length > pages.length ? (pages.at(-1)?.number ?? null) : null,
      isAwaited,
    };
  });
