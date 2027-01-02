import type { Period } from '../visibility/person.ts';
import type { InterviewForm } from './interview.ts';
import type { ItemKind } from './item.ts';

/** What one can choose in the search of the whole archive, beside words. */
export interface Choices {
  readonly kind?: ItemKind | undefined;
  readonly form?: InterviewForm | undefined;
  /** The id of a settlement. */
  readonly place?: string | undefined;
  /** The id of a municipality, a region or a land. */
  readonly area?: string | undefined;
}

/** The first decade from which an archive can have something, and the last that anybody will ask for. */
export const DECADES_ASKED = { first: 1500, last: 2090 } as const;

/**
 * Something "from before 1912" can be from any time. Whoever looks for the thirties of the century before does not mean
 * it, so what says so little of its time has none here.
 */
const MOST_DECADES = 11;

const facet = {
  kind: (kind: ItemKind) => `kind:${kind}`,
  form: (form: InterviewForm) => `form:${form}`,
  place: (settlement: string) => `place:${settlement}`,
  area: (area: string) => `area:${area}`,
  decade: (year: number) => `decade:${year}`,
};

/** What an item needs for somebody to find it with these choices. */
export const facetsAsked = ({ kind, form, place, area }: Choices): readonly string[] => [
  ...(kind ? [facet.kind(kind)] : []),
  ...(form ? [facet.form(form)] : []),
  ...(place ? [facet.place(place)] : []),
  ...(area ? [facet.area(area)] : []),
];

/** The first year of a decade, from what decadesAsked() made of it. */
export const yearOfDecade = (decade: string): number => Number(decade.slice('decade:'.length));

const decadeOf = (year: number): number => year - (year % 10);

/** Each decade between two years, also those in which they lie. It does not matter which of them stands first. */
export function decadesAsked(one: number, other: number): readonly string[] {
  const first = Math.max(decadeOf(Math.min(one, other)), DECADES_ASKED.first);
  const last = Math.min(decadeOf(Math.max(one, other)), DECADES_ASKED.last);
  const decades: string[] = [];
  for (let decade = first; decade <= last; decade += 10) decades.push(facet.decade(decade));
  return decades;
}

/** What the search has to know of an item. */
export interface ItemToFind {
  readonly kind: ItemKind;
  readonly form: InterviewForm | null;
  readonly when: Period;
  readonly settlements: readonly string[];
  /** The municipalities, regions and lands in which these lie. */
  readonly areas: readonly string[];
}

/** By what one can choose an item. */
export function facetsOf({ kind, form, when, settlements, areas }: ItemToFind): readonly string[] {
  const { earliest, latest } = when;
  const decades =
    earliest && latest ? decadesAsked(yearOf(earliest), yearOf(latest)) : ([] as const);
  return [
    facet.kind(kind),
    ...(form ? [facet.form(form)] : []),
    ...settlements.map(facet.place),
    ...new Set(areas.map(facet.area)),
    ...(decades.length > MOST_DECADES ? [] : decades),
  ];
}

const yearOf = (day: string): number => Number(day.slice(0, 4));
