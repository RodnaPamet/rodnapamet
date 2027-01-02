import type { ArchiveFound, ArchiveTotals } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import { writeLog } from '@rodnapamet/core/log';
import * as search from '@rodnapamet/core/search';
import { archiveOfPlace, type DecadeOfPlace } from '@rodnapamet/core/timeline';
import * as totals from '@rodnapamet/core/totals';
import { whereItBroke } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';
import { kept } from './kept.ts';
import { allWholes, findArea, findSettlement, findSettlements } from './places.ts';

/** What of the archive fits, with the names of all places in it. */
export async function searchArchive(wish: search.ArchiveWish): Promise<ArchiveFound> {
  const [place, area] = [
    wish.place === undefined ? undefined : await findSettlement(wish.place),
    wish.area === undefined ? undefined : await findArea(wish.area),
  ];
  const { items, ...counted } = await search.searchArchive(
    // A village that is a part of a town today leads to the town.
    {
      ...wish,
      ...{ place: place?.settlement.id ?? wish.place, area: area?.id ?? wish.area },
    },
    { database: openedDatabase(), clock: systemClock },
  );
  return {
    ...counted,
    items: await Promise.all(items.map(shown)),
    place: place ? { ...named(place.settlement), kind: place.settlement.kind } : null,
    area: area ?? null,
  };
}

export const meetRecording = async () => ({
  id: (await search.anyRecording({ database: openedDatabase() })) ?? null,
});

/**
 * How much there is of each part, counted at most once a minute: that is a question for each region and decade. So
 * somebody who has hidden an item may still see it in a number for a short while, but never the item.
 */
export const totalsOfArchive = kept(
  async (): Promise<ArchiveTotals> => {
    const areas = (await allWholes()).map(({ id, slug }) => ({ id, slug }));
    return totals.totalsOfArchive(areas, { database: openedDatabase() });
  },
  {
    milliseconds: 60_000,
    longest: 10 * 60_000,
    onProblem: (problem) => {
      writeLog({ task: 'totals', broken: whereItBroke(problem) });
    },
  },
);

interface Named {
  readonly id: string;
  readonly name: string;
  readonly nameLatin: string;
}

const named = ({ id, name, nameLatin }: Named): Named => ({ id, name, nameLatin });

async function shown({ width, height, settlements, ...item }: search.ItemInList) {
  const places = await findSettlements(settlements);
  return {
    ...item,
    settlements: places.map(({ settlement }) => named(settlement)),
    picture: pictureOf({ width, height }),
  };
}

const pictureOf = ({ width, height }: Pick<search.ItemAmongOthers, 'width' | 'height'>) =>
  width === null || height === null ? null : { width, height };

/** An item on the page of a settlement. */
export interface ItemOfSettlement extends Pick<
  search.ItemAmongOthers,
  'id' | 'kind' | 'title' | 'date' | 'dated' | 'seconds'
> {
  readonly picture: ReturnType<typeof pictureOf>;
}

/** What the page of a settlement shows of its archive. */
export interface ArchiveOfSettlement {
  readonly count: number;
  readonly decades: readonly (Omit<DecadeOfPlace, 'items'> & {
    readonly items: readonly ItemOfSettlement[];
  })[];
}

export async function archiveOfSettlement(id: string): Promise<ArchiveOfSettlement> {
  const { count, decades } = await archiveOfPlace(id, { database: openedDatabase() });
  return {
    count,
    decades: decades.map((decade) => ({
      ...decade,
      items: decade.items.map((item) => ({ ...item, picture: pictureOf(item) })),
    })),
  };
}
