import type { FoundPlaces, MunicipalityOnMap } from '@rodnapamet/contracts';
import { findPlaces, stewardsOf, type Database, type FoundPlace } from '@rodnapamet/db';
import {
  type CountryAbroad,
  inAddress,
  type NameLanguage,
  type PlaceHistory,
  type PlaceNameKind,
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
  readonly id: string;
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

/** A settlement with what tells where it is. */
export interface SettlementInCatalogue extends SettlementInList {
  readonly municipality: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  /** The settlement that it is a part of today, for one that is merged. */
  readonly mergedInto: string | null;
}

/** What a settlement was called, or is called in another language. */
export interface NameOfSettlement {
  readonly name: string;
  readonly language: NameLanguage;
  readonly kind: PlaceNameKind;
  /** The years in which the state gave it the name and took it away, where the source knows them. */
  readonly since: number | null;
  readonly until: number | null;
}

/** What the page of a settlement tells about the past. Members correct it. */
export interface PastOfSettlement {
  /** The oldest first where we know the years. */
  readonly names: readonly NameOfSettlement[];
  readonly history: PlaceHistory | null;
}

/** Far more than there are, so that a mistake in the list cannot fill the memory. */
const MOST_AREAS = 2_000;
const MOST_SETTLEMENTS = 2_000;
const MOST_PLACES = 30_000;
const MOST_NAMES = 100;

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
            id,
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

/** Every settlement, also those that are merged: old addresses may still lead to them. */
export function listSettlements(database: Reader): Promise<SettlementInCatalogue[]> {
  return database.withViewer(VISITOR, (tx) =>
    tx.settlement.findMany({
      select: {
        id: true,
        name: true,
        nameLatin: true,
        kind: true,
        status: true,
        municipality: true,
        latitude: true,
        longitude: true,
        mergedInto: true,
      },
      orderBy: { id: 'asc' },
      take: MOST_PLACES,
    }),
  );
}

/** How one settlement is and was called, and what members have written about its past. */
export function pastOf(database: Reader, settlement: string): Promise<PastOfSettlement> {
  return database.withViewer(VISITOR, async (tx) => {
    const page = await tx.settlement.findUnique({
      where: { id: settlement },
      select: { history: true, historySource: true },
    });
    const names = await tx.settlementName.findMany({
      // Spellings only help whoever searches.
      where: { settlement, kind: { not: 'spelling' } },
      select: { name: true, language: true, kind: true, since: true, until: true },
      orderBy: [{ until: 'asc' }, { since: 'asc' }, { language: 'asc' }, { name: 'asc' }],
      take: MOST_NAMES,
    });
    return {
      names: names.map((each) => ({ ...each, language: each.language as NameLanguage })),
      history:
        page?.history && page.historySource
          ? { text: page.history, source: page.historySource }
          : null,
    };
  });
}

/**
 * Who looks after the archive of a settlement now, those who have done it for longest first. Each is
 * the name that they chose for its page, or null for whoever gave none.
 */
export const whoLooksAfter = (database: Reader, settlement: string, now: Date) =>
  database.withViewer(VISITOR, (tx) => stewardsOf(tx, settlement, now));

/** Every municipality with those of its settlements whose point on the map we know. */
export async function placesOnMap(
  database: Reader,
  language: 'bg' | 'en',
): Promise<MunicipalityOnMap[]> {
  const nameOf = (it: { readonly name: string; readonly nameLatin: string }) =>
    language === 'bg' ? it.name : it.nameLatin;
  const [wholes, settlements] = await Promise.all([
    listWholes(database),
    listSettlements(database),
  ]);
  const inMunicipality = Map.groupBy(settlements, ({ municipality }) => municipality);
  return wholes.flatMap(({ kind, slug, parts }) =>
    parts.map((part) => ({
      id: part.id,
      name: nameOf(part),
      slug: part.slug,
      country: part.country,
      whole: { kind, slug },
      places: (inMunicipality.get(part.id) ?? []).flatMap((place) =>
        place.status === 'merged' || place.latitude === null || place.longitude === null
          ? []
          : {
              id: place.id,
              name: nameOf(place),
              kind: place.kind,
              status: place.status,
              latitude: onMap(place.latitude),
              longitude: onMap(place.longitude),
            },
      ),
    })),
  );
}

/** To about ten metres, which is less than a dot on the map covers. */
const onMap = (degrees: number) => Math.round(degrees * 10_000) / 10_000;

/** As many as fit on a telephone above its keyboard, and some more to scroll to. */
const MOST_FOUND = 10;

/** The places that somebody may mean who typed this, the most likely first. */
export async function searchPlaces(database: Reader, typed: string): Promise<FoundPlaces> {
  const { places, hasMore } = await database.withViewer(
    VISITOR,
    async (tx) => await findPlaces(tx, typed, MOST_FOUND),
  );
  return { places: places.map((place) => ({ ...place, foundBy: nameThatFits(place) })), hasMore };
}

/** Why a place is in the list, when its name of today does not say so. */
function nameThatFits({ name, because }: FoundPlace): FoundPlaces['places'][number]['foundBy'] {
  // Another way to write a name helps to find it, and would only surprise whoever reads it.
  if (because.name === name || because.kind === 'spelling') return null;
  // Beyond the border the present name is the one in the language of that state.
  return { name: because.name, kind: because.kind === 'present' ? 'foreign' : because.kind };
}
