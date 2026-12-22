import { birthday, type Day } from '../access/age.ts';
import type { Doubt, LifeEvent, LifeEventKind, Person } from './person.ts';

/** Hardly anybody in Bulgaria has lived longer, so whoever was born earlier has died. */
export const OLDEST_LIVING = 110;

/** Whoever has a child older than this is a good deal older. */
export const OLD_CHILD = 95;

/** A child of somebody younger is a mistake in a date. */
export const YOUNGEST_PARENT = 12;

/**
 * "said_deceased": somebody has written that they died, and nothing confirms it. That is enough for the
 * family and for nobody else.
 */
export type LivingStatus = 'deceased' | 'living' | 'said_deceased';

/** What is known about somebody from outside their own record. */
export interface Evidence {
  readonly doubts: readonly Doubt[];
  /**
   * For each child the last day on which it can have been born. Only children who count as deceased
   * themselves are here: a parent who appears because of a living child would give the child away.
   */
  readonly childrenBornBy: readonly Day[];
}

/** Everybody is living until shown otherwise (rule 2 in section 4 of the roadmap). */
export function livingStatus(person: Person, evidence: Evidence, today: Day): LivingStatus {
  if (person.account !== undefined || evidence.doubts.length > 0) return 'living';
  const isOver = (years: number, born: Day | undefined) =>
    born !== undefined && birthday(born, years) < today;
  if (
    isOver(OLDEST_LIVING, bornBy(person, evidence)) ||
    childrenThatFit(person, evidence).some((born) => isOver(OLD_CHILD, born)) ||
    eventsOf(person, 'death').some((death) => isProven(death, person, today))
  ) {
    return 'deceased';
  }
  return deathToldBy(person).size > 0 ? 'said_deceased' : 'living';
}

/** Who says that somebody has died. */
export const deathToldBy = (person: Person): ReadonlySet<string> =>
  new Set(
    [...eventsOf(person, 'death'), ...eventsOf(person, 'burial')].flatMap(
      ({ enteredBy, confirmedBy }) => [enteredBy, ...confirmedBy],
    ),
  );

/** The last day on which somebody can have been born, from their own record and from their children. */
export function bornBy(person: Person, evidence: Evidence): Day | undefined {
  const fromChildren = childrenThatFit(person, evidence).map((day) =>
    birthday(day, -YOUNGEST_PARENT),
  );
  return [ownBirth(person).latest ?? [], ...fromChildren].flat().toSorted()[0];
}

function childrenThatFit(person: Person, { childrenBornBy }: Evidence): readonly Day[] {
  const { earliest } = ownBirth(person);
  if (!earliest) return childrenBornBy;
  return childrenBornBy.filter((day) => birthday(earliest, YOUNGEST_PARENT) <= day);
}

/** Of several dates of birth the last one counts, because it says the least. */
function ownBirth(person: Person): Readonly<Record<'earliest' | 'latest', Day | undefined>> {
  const births = eventsOf(person, 'birth').flatMap(({ when }) => when ?? []);
  const earliest = births.flatMap((birth) => birth.earliest ?? []);
  const latest = births.flatMap((birth) => birth.latest ?? []);
  return {
    earliest: lastOf(earliest),
    latest: latest.length === births.length ? lastOf(latest) : undefined,
  };
}

const lastOf = (days: readonly Day[]): Day | undefined => days.toSorted().at(-1);

/** A death counts for everybody only with a day, a place, and something or somebody else that confirms it. */
function isProven(death: LifeEvent, person: Person, today: Day): boolean {
  const { when, settlement, sources, confirmedBy, enteredBy } = death;
  const born = ownBirth(person).earliest;
  if (!settlement || !when?.latest || when.latest > today) return false;
  if (born && when.latest < born) return false;
  return sources.length > 0 || confirmedBy.some((member) => member !== enteredBy);
}

const eventsOf = ({ events }: Person, wanted: LifeEventKind): readonly LifeEvent[] =>
  events.filter(({ kind }) => kind === wanted);
