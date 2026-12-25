import {
  IDS_ABROAD,
  toLatin,
  type CatalogueAbroad,
  type Land,
  type SettlementAbroad,
} from '@rodnapamet/domain';
import { toMetres } from '../borders.ts';
import type { AnswerAboutPlace, Answers } from './answers.ts';
import type { WrittenArea } from './areas.ts';
import { kindOf } from './kinds.ts';
import type { OurCorrections } from './ours.ts';

export interface OurList extends OurCorrections {
  readonly lands: readonly Land[];
  readonly areas: readonly WrittenArea[];
}

/** Two of the same name that lie closer are one place: a commune of Romania and its village. */
const ONE_PLACE = 3000;

type FoundPlace = Omit<SettlementAbroad, 'id'>;

interface MadeAbroad {
  readonly catalogue: CatalogueAbroad;
  /** Places that we only have from the list before. */
  readonly kept: readonly SettlementAbroad[];
}

/**
 * Makes the list of places abroad. A place keeps the id that it has in the list before. One that
 * the source no longer has stays as it was, because records and members may belong to it.
 */
export function makeAbroad(
  { askedOn, places }: Pick<Answers, 'askedOn' | 'places'>,
  ours: OurList,
  before: readonly SettlementAbroad[],
): MadeAbroad {
  const { lands, areas } = ours;
  const found = withoutTwins(places.flatMap((place) => placeOf(place, ours)));
  const known = new Map(before.map((settlement) => [settlement.wikidata, settlement]));
  const ofList = new Set(found.map(({ wikidata }) => wikidata));
  const fresh = inOrder(
    found.filter(({ wikidata }) => !known.has(wikidata)),
    areas,
  );
  const next = Math.max(IDS_ABROAD.first - 1, ...before.map(({ id }) => id)) + 1;
  const kept = before.filter(({ wikidata }) => !ofList.has(wikidata));
  const settlements = [
    ...kept,
    ...found.flatMap((place) => {
      const id = known.get(place.wikidata)?.id;
      return id === undefined ? [] : [{ id, ...place }];
    }),
    ...fresh.map((place, at) => ({ id: next + at, ...place })),
  ].sort((one, other) => one.id - other.id);
  const inUse = new Set(settlements.map(({ area }) => area));
  const catalogue = {
    validOn: askedOn,
    lands,
    areas: areas
      .filter(({ id }) => inUse.has(id))
      .map(({ id, country, land, name, nameLatin }) => ({ id, country, land, name, nameLatin })),
    settlements,
  };
  return { catalogue, kept };
}

/** A village may lie in two units, because it moved from one to the other. The first of ours counts. */
function areaOf({ units }: AnswerAboutPlace, areas: readonly WrittenArea[]): string | undefined {
  return areas.find((area) => area.units.some((unit) => units.includes(unit)))?.id;
}

function placeOf(place: AnswerAboutPlace, ours: OurList): FoundPlace[] {
  const { wikidata } = place;
  const area = areaOf(place, ours.areas);
  const found = kindOf(place.kinds);
  const kind = ours.kinds[wikidata] ?? found?.kind;
  if (ours.leftOut[wikidata] !== undefined || !area || !kind) return [];
  // Лерин (дем Лерин) is an article about Лерин.
  const name = ours.names[wikidata] ?? place.title.replace(/ \(.*\)$/u, '');
  const [latitude, longitude] = ours.points[wikidata] ?? [place.latitude, place.longitude];
  return [
    {
      wikidata,
      name,
      nameLatin: toLatin(name),
      kind,
      area,
      latitude,
      longitude,
      status: found?.status ?? 'existing',
    },
  ];
}

/** Of two entries for one place the town stays, or the one that Wikidata has had for longer. */
function withoutTwins(places: readonly FoundPlace[]): FoundPlace[] {
  const number = ({ wikidata }: FoundPlace) => Number(wikidata.slice(1));
  const isTown = ({ kind }: FoundPlace) => (kind === 'town' ? 0 : 1);
  return [...Map.groupBy(places, ({ name }) => name).values()].flatMap((namesakes) =>
    namesakes
      .toSorted((one, other) => isTown(one) - isTown(other) || number(one) - number(other))
      .reduce<FoundPlace[]>(
        (kept, place) =>
          kept.some((other) => distanceOf(place, other) < ONE_PLACE) ? kept : [...kept, place],
        [],
      ),
  );
}

function distanceOf(one: FoundPlace, other: FoundPlace): number {
  const [x, y] = toMetres(one);
  const at = toMetres(other);
  return Math.hypot(at[0] - x, at[1] - y);
}

/** By area and name, so that the numbers of the first list tell where a place lies. */
function inOrder(places: readonly FoundPlace[], areas: readonly WrittenArea[]): FoundPlace[] {
  const at = new Map(areas.map(({ id }, index) => [id, index]));
  return places.toSorted(
    (one, other) =>
      (at.get(one.area) ?? 0) - (at.get(other.area) ?? 0) ||
      one.name.localeCompare(other.name, 'bg') ||
      one.wikidata.localeCompare(other.wikidata),
  );
}
