import {
  anyEntry,
  askForOldEntries,
  ENTRIES_ON_PAGE,
  findEntries,
  forgetEntry,
  foundToShow,
  keepEntry,
  lockItem,
  surroundingsOf,
  textsToFind,
  type Database,
  type EntryToKeep,
  type FoundItem,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  asWritten,
  decadesAsked,
  extractFor,
  facetsAsked,
  facetsOf,
  periodOf,
  soundsIn,
  termsAsked,
  termsIn,
  VISITOR,
  type Choices,
  type ExtractPart,
  type ItemDate,
  type TermAsked,
} from '@rodnapamet/domain';
import { namesShown } from './archive/names.ts';
import { openIn, type PublicItem, type PublicRecording } from './archive/published.ts';
import type { Clock } from './clock.ts';

interface Tools {
  readonly database: Pick<Database, 'withViewer'>;
  readonly clock: Clock;
}

/**
 * Writes an item into the search as a visitor reads it on its page, so nothing can get in that is not for everybody. If
 * it has no page, it goes out. Nobody can change the item in the meantime.
 */
export const indexItem = (
  id: string,
  { database, clock }: Tools & { readonly database: Pick<Database, 'withSystem'> },
): Promise<void> =>
  database.withSystem('Writes a published item into the search', async (tx) => {
    await lockItem(tx, id);
    const entry = await database.withViewer(VISITOR, async (visitor) => {
      const item = await openIn(visitor, id, clock);
      return item && (await entryOf(visitor, id, item));
    });
    await (entry ? keepEntry(tx, entry, clock.now()) : forgetEntry(tx, id));
  });

const MONTH = 30 * 24 * 60 * 60 * 1000;
const AT_ONCE = 1000;

/**
 * Has everything written anew once in a month, for two reasons that no change of the item tells us: a name becomes
 * public when enough years have passed, and a settlement gets another name or belongs to another municipality. Answers
 * whether there is more.
 */
export const renewSearch = ({
  database,
  clock,
}: {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}): Promise<boolean> =>
  database.withSystem('Asks for the oldest entries of the search', async (tx) => {
    const now = clock.now();
    const before = new Date(now.getTime() - MONTH);
    return (await askForOldEntries(tx, { before, now, most: AT_ONCE })) === AT_ONCE;
  });

async function entryOf(
  tx: ViewerTransaction,
  id: string,
  item: PublicItem | PublicRecording,
): Promise<EntryToKeep> {
  const around = await surroundingsOf(tx, item.settlements);
  const { form, chapters } = item.kind === 'audio' ? item : { form: null, chapters: [] };
  const about = [
    item.description,
    item.dated,
    item.institution,
    item.source,
    ...chapters.map(({ title }) => title),
    ...around.names,
  ];
  return {
    item: id,
    facets: facetsOf({
      ...around,
      form,
      kind: item.kind,
      when: item.date ? periodOf(item.date) : {},
    }),
    words: {
      title: bothIn(item.title),
      people: bothIn(namesIn(item).join(' ')),
      about: bothIn(about.filter((text) => text !== null).join(' ')),
      texts: termsIn((await textsToFind(tx, [id])).map(({ body }) => body).join(' ')),
    },
  };
}

/** The words, and how they sound. Of long texts only the words are kept, or they would take twice the room. */
const bothIn = (text: string): readonly string[] => [...termsIn(text), ...soundsIn(text)];

/** Those of whom everybody may read, also of those who speak only what they have agreed to. */
const namesIn = (item: PublicItem | PublicRecording): string[] =>
  [...item.mentions, ...(item.kind === 'audio' ? item.speakers : [])].flatMap(
    ({ name }) => name ?? [],
  );

/** What somebody looks for in the whole archive. */
export interface ArchiveWish extends Choices {
  /** Words that stand anywhere. */
  readonly typed: string;
  /** Words that stand in the name of somebody. */
  readonly family: string;
  /** Years. What lies only partly between them is found too. */
  readonly from?: number | undefined;
  readonly to?: number | undefined;
  /** From 1. */
  readonly page: number;
}

/** Where the words stand that somebody typed, if not in the title. */
export interface FoundWhere {
  readonly where: 'about' | 'people' | 'texts';
  readonly parts: ExtractPart[];
}

/** An item as it stands beside others. */
export interface ItemAmongOthers extends Pick<
  FoundItem,
  'dated' | 'height' | 'id' | 'kind' | 'seconds' | 'width'
> {
  readonly title: string;
  readonly date: ItemDate | null;
  readonly settlements: readonly string[];
}

/** An item in a list. */
export interface ItemInList extends ItemAmongOthers {
  /** Nothing if there is nothing to read of it but its title. */
  readonly extract: FoundWhere | null;
}

export interface ArchiveFound {
  readonly items: ItemInList[];
  /** How many there are. Whoever wants to know of more than a thousand has to say more. */
  readonly count: number;
  readonly isMore: boolean;
  /** The page on which the list goes on. */
  readonly next: number | null;
}

/** The items with all that somebody wishes, as they are at this moment. */
export function searchArchive(
  wish: ArchiveWish,
  { database, clock }: Tools,
): Promise<ArchiveFound> {
  const words = termsAsked(wish.typed);
  const family = termsAsked(wish.family);
  const some = decadesOf(wish);
  // Nobody has anything from such a time.
  if (some?.length === 0)
    return Promise.resolve({ items: [], count: 0, isMore: false, next: null });
  return database.withViewer(VISITOR, async (tx) => {
    const found = await findEntries(tx, {
      words,
      family,
      page: wish.page,
      all: facetsAsked(wish),
      some: some ?? [],
    });
    const items = await foundToShow(tx, found.items);
    const extracts = await extractsOf(tx, items, { asked: [...words, ...family], clock });
    const { count, isMore } = found;
    return {
      items: items.map((item) => inList(item, extracts.get(item.id) ?? null)),
      count,
      isMore,
      next: wish.page * ENTRIES_ON_PAGE < count ? wish.page + 1 : null,
    };
  });
}

/** Nothing if somebody does not mind the time. */
const decadesOf = ({
  from,
  to,
}: Pick<ArchiveWish, 'from' | 'to'>): readonly string[] | undefined =>
  from === undefined && to === undefined ? undefined : decadesAsked(from ?? 1, to ?? 9999);

const inList = (
  { id, kind, title, dated, settlements, width, height, seconds, edtf, calendar }: FoundItem,
  extract: FoundWhere | null,
): ItemInList => ({
  ...{ id, kind, title, dated, settlements, width, height, seconds, extract },
  date: edtf === null ? null : { edtf, calendar },
});

/**
 * Where the words stand in some items, or how the description of each begins. What takes longer to read is asked for
 * those alone in which nothing was found before.
 */
async function extractsOf(
  tx: ViewerTransaction,
  items: readonly FoundItem[],
  { asked, clock }: { readonly asked: readonly TermAsked[]; readonly clock: Clock },
): Promise<ReadonlyMap<string, FoundWhere>> {
  const found = new Map<string, FoundWhere>();
  const look = (id: string, where: FoundWhere['where'], text: string, words = asked) => {
    const parts = [...extractFor(text, words)];
    if (!found.has(id) && parts.some(({ isFound }) => isFound)) found.set(id, { where, parts });
  };
  const wanted = items.filter(({ title }) => !asked.every((word) => standsIn(title, word)));
  const left = () => wanted.filter(({ id }) => !found.has(id));
  const read = async (ids: readonly string[], most?: number) => {
    const texts = await textsToFind(tx, ids, most);
    for (const { item, body } of texts) look(item, 'texts', body, asWritten(asked));
    return texts;
  };
  for (const { id, description } of wanted) look(id, 'about', description ?? '');
  const names = await namesShown(tx, left(), clock);
  for (const { id } of left()) look(id, 'people', (names.get(id) ?? []).join(', '));
  const first = await read(
    left().map(({ id }) => id),
    FIRST_TEXTS,
  );
  for (const { id } of left())
    if (first.filter(({ item }) => item === id).length === FIRST_TEXTS) await read([id]);
  for (const { id, description } of items)
    if (!found.has(id) && description !== null)
      found.set(id, { where: 'about', parts: [...extractFor(description, asked)] });
  return found;
}

/** So many texts of each item are asked for at once. Most items have less, and a book is read whole only if it must be. */
const FIRST_TEXTS = 10;

const standsIn = (text: string, word: TermAsked): boolean =>
  extractFor(text, [word]).some(({ isFound }) => isFound);

/** A recording by chance, for whoever does not know what to look for. */
export const anyRecording = ({ database }: Pick<Tools, 'database'>): Promise<string | undefined> =>
  database.withViewer(VISITOR, (tx) => anyEntry(tx, facetsAsked({ kind: 'audio' })[0] ?? ''));
