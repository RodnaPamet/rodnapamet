import type { Catalogue, Settlement } from '@rodnapamet/domain';
import { kindOf } from './official.ts';

/** A settlement in the list inside the old phone app. */
export interface AppPlace {
  /** Of no use: the old list gave some codes to more than one settlement. */
  readonly Kod: string;
  readonly Name: string;
  readonly Type: string;
  readonly Oblast: string;
  readonly Obstina: string;
}

/** Which of our settlements each entry of the app's list means, and what is left over. */
export interface Matches {
  readonly matched: ReadonlyMap<AppPlace, Settlement>;
  /** Entries of the app that more than one of our settlements could be. A person decides. */
  readonly unclear: readonly AppPlace[];
  readonly onlyInApp: readonly AppPlace[];
  readonly onlyOurs: readonly Settlement[];
}

/** Compares by name, kind and municipality, because the codes of the app cannot be trusted. */
export function matchAppList(list: readonly AppPlace[], { settlements }: Catalogue): Matches {
  const ours = Map.groupBy(settlements, ({ name, kind, municipality }) =>
    keyOf(name, kind, municipality),
  );
  const theirs = Map.groupBy(list, ({ Name, Type, Obstina }) => keyOf(Name, kindOf(Type), Obstina));
  const matched = new Map<AppPlace, Settlement>();
  const unclear: AppPlace[] = [];
  const onlyInApp: AppPlace[] = [];
  for (const [key, entries] of theirs) {
    const [settlement, ...others] = ours.get(key) ?? [];
    const [entry, ...more] = entries;
    if (settlement === undefined) onlyInApp.push(...entries);
    else if (entry === undefined || more.length > 0 || others.length > 0) unclear.push(...entries);
    else matched.set(entry, settlement);
  }
  const onlyOurs = [...ours].flatMap(([key, places]) => (theirs.has(key) ? [] : places));
  return { matched, unclear, onlyInApp, onlyOurs };
}

const keyOf = (name: string, kind: string, municipality: string) =>
  // The name in brackets tells two of the same name apart. The app does without.
  [name.replace(/ \(.+\)$/u, ''), kind, municipality].join('|');

/** The comparison in words. */
export function reportOf({ matched, unclear, onlyInApp, onlyOurs }: Matches): string {
  return [
    `Clear: ${matched.size}`,
    `More than one of the same name, kind and municipality: ${unclear.length}`,
    ...unclear.map(lineOf),
    `Only in the app: ${onlyInApp.length}`,
    ...onlyInApp.map(lineOf),
    `Only in our catalogue: ${onlyOurs.length}`,
    ...onlyOurs.map(({ id, name, municipality }) => `  ${id} ${name}, ${municipality}`),
  ].join('\n');
}

const lineOf = ({ Name, Type, Obstina }: AppPlace) => `  ${Type} ${Name}, ${Obstina}`;
