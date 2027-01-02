import {
  listSettlements,
  listWholes,
  pastOf,
  placesOnMap,
  searchPlaces,
  whoLooksAfter,
  type SettlementInCatalogue,
  settlementsOf,
} from '@rodnapamet/core/places';
import { writeLog } from '@rodnapamet/core/log';
import { nearest, type Point, whereItBroke } from '@rodnapamet/domain';
import {
  isWhole,
  type Municipality,
  numberIn,
  settlementPage,
  type SettlementPlace,
  type Whole,
} from '../shell/site-map.ts';
import type { Settled } from '../places/whereabouts.ts';
import { openedDatabase } from './database.ts';
import { kept } from './kept.ts';

const KEEPING = {
  milliseconds: 10 * 60_000,
  longest: 20 * 60_000,
  onProblem: (problem: unknown) => {
    writeLog({ task: 'places', broken: whereItBroke(problem) });
  },
};

/** Every region and land with its municipalities, at hand for each question about an address. */
export const allWholes = kept(
  async () => (await listWholes(openedDatabase())).filter(isWhole),
  KEEPING,
);

/** What the map shows, once for each language, because it is the largest answer that we have. */
export const pointsIn = {
  bg: kept(() => placesOnMap(openedDatabase(), 'bg'), KEEPING),
  en: kept(() => placesOnMap(openedDatabase(), 'en'), KEEPING),
};

/** The municipalities of a region or a land. */
export async function municipalitiesOf({ kind, slug }: Whole) {
  const wholes = await allWholes();
  return wholes.find((each) => each.kind === kind && each.slug === slug)?.parts ?? [];
}

export async function findMunicipality({ whole, slug }: Municipality) {
  const municipalities = await municipalitiesOf(whole);
  return municipalities.find((each) => each.slug === slug);
}

/** A municipality, a region or a land by its id. The last two can be called by their names in addresses too. */
export async function findArea(id: string) {
  for (const whole of await allWholes()) {
    const { kind, name, nameLatin, parts } = whole;
    if (whole.id === id || whole.slug === id) return { id: whole.id, kind, name, nameLatin };
    const part = parts.find((each) => each.id === id);
    if (part) return { ...pickNames(part), id, kind: 'municipality' as const };
  }
  return undefined;
}

const pickNames = ({ name, nameLatin }: { readonly name: string; readonly nameLatin: string }) => ({
  name,
  nameLatin,
});

/** The places of a municipality, by its id. */
export const placesOf = (id: string) => settlementsOf(openedDatabase(), id);

/** A settlement, and where it belongs. */
const isOnMap = (place: SettlementInCatalogue): place is OnMap =>
  place.latitude !== null && place.longitude !== null;

type OnMap = SettlementInCatalogue & Point;

interface Catalogue {
  readonly byNumber: ReadonlyMap<string, Settled>;
  /** Those that have a page. */
  readonly withPage: readonly SettlementInCatalogue[];
  readonly onMap: readonly OnMap[];
}

/** Every settlement: whichever page somebody asks for, its neighbours are needed too. */
const allSettlements = kept(async (): Promise<Catalogue> => {
  const [wholes, settlements] = [await allWholes(), await listSettlements(openedDatabase())];
  const homes = new Map(
    wholes.flatMap(({ kind, slug, parts }) => {
      const whole = { kind, slug } as Whole;
      return parts.map((municipality) => [municipality.id, { whole, municipality }] as const);
    }),
  );
  const byNumber = new Map(
    settlements.flatMap((settlement) => {
      const home = homes.get(settlement.municipality ?? '');
      return home ? [[settlement.id, { settlement, ...home }] as const] : [];
    }),
  );
  const withPage = [...byNumber.values()].flatMap(({ settlement }) =>
    settlement.mergedInto === null ? settlement : [],
  );
  return { byNumber, withPage, onMap: withPage.filter(isOnMap) };
}, KEEPING);

/** One that has become a part of another has no page of its own, so the other is found for it. */
export async function findSettlement(id: string): Promise<Settled | undefined> {
  const { byNumber } = await allSettlements();
  const found = byNumber.get(id);
  return found?.settlement.mergedInto ? byNumber.get(found.settlement.mergedInto) : found;
}

/** Several at once. Two villages may be one today, which then stands there once. */
export async function findSettlements(ids: readonly string[]): Promise<Settled[]> {
  const found: Record<string, Settled> = {};
  for (const id of ids) {
    const settled = await findSettlement(id);
    if (settled) found[settled.settlement.id] = settled;
  }
  return Object.values(found);
}

/** The villages and towns of several people, each by the number under which somebody has told of it. */
export async function findHomes(
  people: readonly { readonly settlement?: string }[],
): Promise<ReadonlyMap<string, Settled>> {
  const found = new Map<string, Settled>();
  for (const { settlement } of people) {
    const settled = settlement === undefined ? undefined : await findSettlement(settlement);
    if (settlement !== undefined && settled) found.set(settlement, settled);
  }
  return found;
}

/** Those that have a page, which are all that did not become a part of another. */
export const settlementsWithPage = async () => (await allSettlements()).withPage;

/** The settlement that a page is about, if that is exactly its address. The proxy leads there. */
export async function settlementOn({ pathname, params }: SettlementPlace) {
  const found = await findSettlement(numberIn(params.settlement) ?? '');
  const right = found && settlementPage(found.settlement);
  return right?.pathname === pathname && right.params.settlement === params.settlement
    ? found
    : undefined;
}

const MOST_NEIGHBOURS = 6;

/** The closest settlements, also those beyond a border. */
export async function neighboursOf(settlement: SettlementInCatalogue) {
  if (!isOnMap(settlement)) return [];
  return nearest((await allSettlements()).onMap, settlement, MOST_NEIGHBOURS);
}

/** The places that somebody may mean who typed this. */
export const placesLike = (typed: string) => searchPlaces(openedDatabase(), typed);

/** How a settlement was called and what members have written about its past, by its number. */
export const pastOfSettlement = (id: string) => pastOf(openedDatabase(), id);

/** Those who look after its archive now: the names that they chose for the page, or null. */
export const stewardsOfSettlement = (id: string) => whoLooksAfter(openedDatabase(), id, new Date());
