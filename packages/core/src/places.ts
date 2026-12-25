import type { Database } from '@rodnapamet/db';
import {
  type CountryAbroad,
  inAddress,
  type SettlementKind,
  type SettlementStatus,
  VISITOR,
} from '@rodnapamet/domain';

type Reader = Pick<Database, 'withViewer'>;

/** A municipality of today, or what comes closest to one abroad. */
export interface PartOfWhole {
  readonly id: string;
  readonly name: string;
  readonly nameLatin: string;
  /** Its own within the region or land: see inAddress. */
  readonly slug: string;
  readonly country: 'BG' | CountryAbroad;
  /** How many settlements it has, with those where nobody lives any more. */
  readonly settlements: number;
}

/** A region of Bulgaria, or a land beyond the border where Bulgarian families come from. */
export interface Whole {
  readonly kind: 'region' | 'land';
  readonly name: string;
  readonly nameLatin: string;
  readonly slug: string;
  readonly parts: readonly PartOfWhole[];
}

/** One of the settlements of a municipality. */
export interface SettlementInList {
  readonly id: string;
  readonly name: string;
  readonly nameLatin: string;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
}

/** Far more than there are, so that a mistake in the list cannot fill the memory. */
const MOST_AREAS = 2_000;
const MOST_SETTLEMENTS = 2_000;

/** A merged settlement is a part of another one, which stands in the list itself. */
const OF_ITS_OWN = { status: { not: 'merged' } } as const;

/** Every region and land with its municipalities. There are few enough to keep them all at hand. */
export function listWholes(database: Reader): Promise<Whole[]> {
  return database.withViewer(VISITOR, async (tx) => {
    const areas = await tx.area.findMany({
      select: {
        id: true,
        kind: true,
        name: true,
        nameLatin: true,
        slug: true,
        partOf: true,
        country: true,
        _count: { select: { settlements: { where: OF_ITS_OWN } } },
      },
      orderBy: { id: 'asc' },
      take: MOST_AREAS,
    });
    const parts = Map.groupBy(areas, ({ partOf }) => partOf);
    return areas.flatMap(({ id, kind, name, nameLatin, slug }) =>
      kind === 'municipality' || slug === null
        ? []
        : {
            kind,
            name,
            nameLatin,
            slug,
            parts: (parts.get(id) ?? []).map((part) => ({
              id: part.id,
              name: part.name,
              nameLatin: part.nameLatin,
              slug: inAddress(part.nameLatin),
              country: part.country as PartOfWhole['country'],
              settlements: part._count.settlements,
            })),
          },
    );
  });
}

/** The settlements of one municipality, also those where nobody lives any more. */
export function settlementsOf(database: Reader, municipality: string): Promise<SettlementInList[]> {
  return database.withViewer(VISITOR, (tx) =>
    tx.settlement.findMany({
      where: { municipality, ...OF_ITS_OWN },
      select: { id: true, name: true, nameLatin: true, kind: true, status: true },
      orderBy: { id: 'asc' },
      take: MOST_SETTLEMENTS,
    }),
  );
}
