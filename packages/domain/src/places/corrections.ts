import type { NameLanguage } from '../orthography/sound.ts';
import type { SettlementStatus } from './catalogue.ts';
import { isAround } from './abroad.ts';
import { isBulgarianName } from './faults.ts';
import { canBeNameOf, type PlaceName, type PlaceNameSource } from './names.ts';
import type { Point } from './near.ts';

/** The names that members can correct: not those that a state gives today. */
export const OTHER_NAME_KINDS = ['former', 'local', 'foreign'] as const;

/** A name of a settlement that a state does not give it today. */
export interface NameFact {
  readonly language: NameLanguage;
  readonly name: string;
  readonly kind: (typeof OTHER_NAME_KINDS)[number];
  /** The years from which and until which it was in use, if anybody knows them. */
  readonly since: number | null;
  readonly until: number | null;
  readonly source: PlaceNameSource;
}

/** What a page tells of the past of a settlement, and from where that is known. */
export interface PlaceHistory {
  readonly text: string;
  readonly source: string;
}

/** Everything on the page of a settlement that members can correct. */
export interface PlaceFacts {
  /** What we call a place, or null where the state gives the name, as it does in Bulgaria. */
  readonly ours: string | null;
  readonly point: Point | null;
  readonly names: readonly NameFact[];
  readonly history: PlaceHistory | null;
}

export const MOST_OTHER_NAMES = 30;
export const HISTORY_LENGTH = { min: 20, max: 3000 } as const;
/** From where somebody knows what they write: a book with its page, a document, a person's memory. */
export const FACT_SOURCE_LENGTH = { min: 5, max: 300 } as const;
/** So many suggestions of one member can wait. Whoever reads them does it in their free time. */
export const MOST_WAITING_CORRECTIONS = 20;

export const CORRECTION_STATES = ['waiting', 'accepted', 'declined'] as const;
export type CorrectionState = (typeof CORRECTION_STATES)[number];

/** One part of a page before and after. Null where there is nothing. */
export interface Change<Part> {
  readonly before: Part | null;
  readonly after: Part | null;
}

/**
 * How two versions of a page differ, by the parts that do. Of the names only those that differ, one by one:
 * a name that was written differently has gone, and another has come.
 */
export interface PlaceChanges {
  readonly ours?: Change<string>;
  readonly point?: Change<Point>;
  readonly names?: readonly Change<NameFact>[];
  readonly history?: Change<PlaceHistory>;
}

// In one order, because a database gives the parts of an object back in another one.
const WRITTEN = [
  ...['latitude', 'longitude', 'text'],
  ...['language', 'name', 'kind', 'since', 'until', 'source'],
];

const isSame = (one: unknown, other: unknown) =>
  JSON.stringify(one, WRITTEN) === JSON.stringify(other, WRITTEN);

const keyOf = ({ language, name }: Pick<NameFact, 'language' | 'name'>) => `${language} ${name}`;

const byKey = (names: readonly NameFact[]) => new Map(names.map((name) => [keyOf(name), name]));

const changeOf = <Part>(before: Part | null, after: Part | null): Change<Part> | undefined =>
  isSame(before, after) ? undefined : { before, after };

/** What has to change so that one version of a page becomes another. Has no parts if nothing does. */
export function differences(from: PlaceFacts, to: PlaceFacts): PlaceChanges {
  const [before, after] = [byKey(from.names), byKey(to.names)];
  const names = [...new Set([...before.keys(), ...after.keys()])].flatMap((key) => {
    const change = changeOf(before.get(key) ?? null, after.get(key) ?? null);
    return change === undefined ? [] : [change];
  });
  const ours = changeOf(from.ours, to.ours);
  const point = changeOf(from.point, to.point);
  const history = changeOf(from.history, to.history);
  return {
    ...(ours && { ours }),
    ...(point && { point }),
    ...(names.length > 0 && { names }),
    ...(history && { history }),
  };
}

/**
 * The page with these changes, or undefined if it no longer says what they want to change: then
 * somebody else was faster, and a person has to look again.
 */
export function applied(facts: PlaceFacts, changes: PlaceChanges): PlaceFacts | undefined {
  const { ours, point, names: ofNames = [], history } = changes;
  const names = byKey(facts.names);
  const isAsBefore =
    (!ours || isSame(facts.ours, ours.before)) &&
    (!point || isSame(facts.point, point.before)) &&
    (!history || isSame(facts.history, history.before)) &&
    ofNames.every(({ before, after }) => {
      const [name] = [before, after].flatMap((one) => (one === null ? [] : [keyOf(one)]));
      return name !== undefined && isSame(names.get(name) ?? null, before);
    });
  if (!isAsBefore) return undefined;

  for (const { before, after } of ofNames) {
    if (before !== null) names.delete(keyOf(before));
    if (after !== null) names.set(keyOf(after), after);
  }
  return {
    ours: ours ? ours.after : facts.ours,
    point: point ? point.after : facts.point,
    names: [...names.values()],
    history: history ? history.after : facts.history,
  };
}

/** Names that somebody has left as they were keep their source, and all others are theirs. */
export function withSources(
  wanted: readonly Omit<NameFact, 'source'>[],
  present: readonly NameFact[],
): NameFact[] {
  const names = byKey(present);
  return wanted.map((name) => {
    const before = names.get(keyOf(name));
    return before !== undefined && isSame({ ...name, source: before.source }, before)
      ? before
      : { ...name, source: 'members' };
  });
}

/** The same name as our lists write it. */
export function asPlaceName(
  settlement: number,
  { since, until, ...name }: Omit<NameFact, 'kind'> & Pick<PlaceName, 'kind'>,
): PlaceName {
  const years = { ...(since !== null && { since }), ...(until !== null && { until }) };
  return { settlement, ...name, ...years };
}

/** What has to be known about a settlement to say what its page can tell. */
export interface CorrectedPlace {
  /** What Bulgarians call it today. */
  readonly name: string;
  /** The language in which its state writes, if that is not Bulgarian. */
  readonly language?: NameLanguage;
  readonly status: SettlementStatus;
  /** Whether no official register says what Bulgarians call it, so that we say it. */
  readonly isNamedByUs: boolean;
}

/** The parts of a page that cannot be right, as far as a machine can tell. */
export function wrongParts(
  { ours, point, names, history }: PlaceFacts,
  { name, language, status, isNamedByUs }: CorrectedPlace,
  year: number,
): (keyof PlaceFacts)[] {
  const place = { name: ours ?? name, ...(language !== undefined && { language }) };
  const isRight: Readonly<Record<keyof PlaceFacts, boolean>> = {
    ours: isNamedByUs ? ours !== null && isBulgarianName(ours) : ours === null,
    // Nobody finds an existing place that has no point.
    point: point === null ? status !== 'existing' : isAround(point),
    names:
      names.length <= MOST_OTHER_NAMES &&
      byKey(names).size === names.length &&
      names.every((other) => canBeNameOf(place, asPlaceName(0, other), year)),
    history:
      history === null ||
      (fits(history.text, HISTORY_LENGTH) && fits(history.source, FACT_SOURCE_LENGTH)),
  };
  return (['ours', 'point', 'names', 'history'] as const).filter((part) => !isRight[part]);
}

const fits = (text: string, { min, max }: { readonly min: number; readonly max: number }) =>
  text.length >= min && text.length <= max;
