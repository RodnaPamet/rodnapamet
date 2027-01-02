import { entriesInTime, foundToShow, type Database, type FoundItem } from '@rodnapamet/db';
import { facetsAsked, periodOf, VISITOR, yearOfDecade } from '@rodnapamet/domain';
import type { ItemAmongOthers } from '../search.ts';

/** Some of the items from ten years. */
export interface DecadeOfPlace {
  /** The first of these years. Nothing for items whose time nobody knows, or only very roughly. */
  readonly decade: number | null;
  /** In the order of their time. */
  readonly items: readonly ItemAmongOthers[];
  /** Whether there are others from then. */
  readonly isMore: boolean;
}

export interface ArchiveOfPlace {
  readonly count: number;
  /** The oldest first. Each item stands in one of them only, also if it can be from several. */
  readonly decades: readonly DecadeOfPlace[];
}

/** So few items stand on the page of a settlement all of them. */
const ALL_OF_THEM = 8;
/** Otherwise this many of each decade: a row on a wide screen. */
const OF_DECADE = 4;

/** What everybody may see of the archive of a settlement at this moment. */
export async function archiveOfPlace(
  settlement: string,
  { database }: { readonly database: Pick<Database, 'withViewer'> },
): Promise<ArchiveOfPlace> {
  const { found, items } = await database.withViewer(VISITOR, async (tx) => {
    const entries = await entriesInTime(tx, {
      facets: facetsAsked({ place: settlement }),
      most: ALL_OF_THEM,
    });
    const shown = await foundToShow(
      tx,
      entries.map(({ item }) => item),
    );
    return { found: entries, items: new Map(shown.map((item) => [item.id, item])) };
  });
  // Something may have been hidden between the two questions. Then it does not count either.
  const entries = found.filter(({ item }) => items.has(item));
  const count = (found[0]?.ofAll ?? 0) - (found.length - entries.length);
  const most = count <= ALL_OF_THEM ? ALL_OF_THEM : OF_DECADE;
  const decades = [...new Set(entries.map(({ decade }) => decade))].map((decade) => {
    const ofIt = entries.filter((entry) => entry.decade === decade);
    const chosen = ofIt.slice(0, most);
    const gone = found.filter((entry) => entry.decade === decade).length - ofIt.length;
    return {
      decade: decade === null ? null : yearOfDecade(decade),
      items: chosen
        .flatMap(({ item }) => items.get(item) ?? [])
        .sort(byTime)
        .map(beside),
      isMore: (ofIt[0]?.ofDecade ?? 0) - gone > chosen.length,
    };
  });
  return { count, decades };
}

const beside = (item: FoundItem): ItemAmongOthers => ({
  id: item.id,
  kind: item.kind,
  title: item.title,
  dated: item.dated,
  date: item.edtf === null ? null : { edtf: item.edtf, calendar: item.calendar },
  settlements: item.settlements,
  width: item.width,
  height: item.height,
  seconds: item.seconds,
});

const beginOf = ({ edtf, calendar }: FoundItem): string =>
  (edtf === null ? undefined : periodOf({ edtf, calendar }).earliest) ?? '';

const byTime = (one: FoundItem, other: FoundItem): number =>
  beginOf(one).localeCompare(beginOf(other), 'en');
