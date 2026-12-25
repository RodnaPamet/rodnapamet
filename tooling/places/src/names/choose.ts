import type { PlaceName } from '@rodnapamet/domain';
import { differenceOf, type Sounds } from './alike.ts';

export type Found = Omit<PlaceName, 'kind'> & {
  readonly sounds: Sounds;
  /** Official names of Wikidata and those that a person chose need no other source. */
  readonly isSure: boolean;
};

/** Names that differ less are spellings of one name. */
const ONE_NAME = 0.35;
/** A foreign name that differs less is only the Bulgarian one in the letters of the others. */
const ANOTHER_NAME = 0.5;

/** The best known first: those we are sure of, from Wikidata, then what most spellings on old maps are like. */
export function sorted(names: readonly Found[]): Found[] {
  const rank = ({ isSure, source }: Found) => (isSure ? 0 : source === 'wikidata' ? 1 : 2);
  const strangeness = new Map(
    names.map((one) => [
      one,
      names.reduce((sum, other) => sum + differenceOf(one.sounds, other.sounds), 0) -
        (one.name.endsWith('кьой') ? 1 : 0),
    ]),
  );
  return once(
    names.toSorted(
      (one, other) =>
        rank(one) - rank(other) ||
        (strangeness.get(one) ?? 0) - (strangeness.get(other) ?? 0) ||
        one.name.localeCompare(other.name, 'bg'),
    ),
  );
}

/** One of the names that sound the same, with all the years in which any of them was the name. */
function once(names: readonly Found[]): Found[] {
  const bySound = Map.groupBy(names, ({ sounds }) => sounds.join(''));
  return [...bySound.values()].flatMap((same) => {
    const [first] = same;
    if (!first) return [];
    const { settlement, name, language, source, isSure, sounds } = first;
    const dated = same.filter((one) => one.since !== undefined || one.until !== undefined);
    const since = dated.map((one) => one.since).filter((year) => year !== undefined);
    const until = dated.map((one) => one.until).filter((year) => year !== undefined);
    return [
      {
        ...{ settlement, name, language, source, isSure, sounds },
        ...(since.length > 0 && since.length === dated.length ? { since: Math.min(...since) } : {}),
        ...(until.length > 0 && until.length === dated.length ? { until: Math.max(...until) } : {}),
      },
    ];
  });
}

/** Endings of Turkish names: Балабанлъ is not only a spelling of Балабаново. */
const TURKISH_END = /(?:l[iu]|la|l[ae]re?|dzhik|dzhuk|kioi|oglu)$/u;

export function isAnother(present: Sounds, name: Found): boolean {
  const ends = (sounds: Sounds) => TURKISH_END.test(sounds.join(''));
  return (
    name.until !== undefined ||
    differenceOf(present, name.sounds) > ONE_NAME ||
    (ends(name.sounds) && !ends(present))
  );
}

/**
 * The names of a settlement in the language of its state or in Bulgarian: those that are other names
 * than the present ones, and those that are only spellings.
 */
export function otherNames(presents: readonly Sounds[], names: readonly Found[]): PlaceName[] {
  const former = heads(names.filter((name) => presents.every((one) => isAnother(one, name))));
  return names.map((name) => nameOf(name, former.includes(name) ? 'former' : 'spelling'));
}

interface Foreign {
  /** In one language. */
  readonly names: readonly Found[];
  readonly former: readonly Found[];
  /** Whether a name that is like none of ours can belong to nobody else. */
  readonly isTheirs: boolean;
}

/** The names in another language that say more than the present one in other letters. */
export function foreignNames(
  presents: readonly Sounds[],
  { names, former, isTheirs }: Foreign,
): PlaceName[] {
  const isAnotherThanNow = (sounds: Sounds) =>
    presents.every((present) => differenceOf(present, sounds) > ANOTHER_NAME);
  const isFormer = (sounds: Sounds) =>
    former.some(
      (name) =>
        differenceOf(name.sounds, sounds) <= ONE_NAME ||
        // Çobandere is what Bulgarian lists have as Чован, but Akdere is another village.
        (isAnotherThanNow(sounds) &&
          name.sounds.join('').startsWith(sounds.join('').slice(0, 3)) &&
          differenceOf([name.sounds.join('')], [sounds.join('')]) <= ANOTHER_NAME),
    );
  const kept = once(names).filter(
    ({ isSure, sounds }) =>
      isSure ||
      isFormer(sounds) ||
      // The Turkish names came to Wikidata by the present names, so namesakes have one another's.
      (isTheirs && isAnotherThanNow(sounds)),
  );
  const shown = heads(kept);
  return kept.map((name) => nameOf(name, shown.includes(name) ? 'foreign' : 'spelling'));
}

/** Leaves out every name that is only another spelling of one before it. */
function heads(names: readonly Found[]): Found[] {
  return names.reduce<Found[]>(
    (kept, name) =>
      name.until === undefined &&
      kept.some(({ sounds }) => differenceOf(sounds, name.sounds) <= ONE_NAME)
        ? kept
        : [...kept, name],
    [],
  );
}

export function nameOf(
  { settlement, name, language, since, until, source }: Found,
  kind: PlaceName['kind'],
): PlaceName {
  return {
    ...{ settlement, name, language, kind },
    ...(since === undefined ? {} : { since }),
    ...(until === undefined ? {} : { until }),
    source,
  };
}
