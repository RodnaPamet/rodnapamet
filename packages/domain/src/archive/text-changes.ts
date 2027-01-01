/** Some lines of a text, and those that stand in their place in another. One of the two can be empty, never both. */
export interface TextChange {
  /** How many lines of the first text come before it. */
  readonly at: number;
  readonly before: readonly string[];
  readonly after: readonly string[];
}

/** Comparing more takes too long. Two texts of one page never differ so much, only the texts of two pages do. */
const MOST_CELLS = 4_000_000;

const linesOf = (text: string): readonly string[] => text.split('\n');

/** What was changed in a text, line by line from its beginning, with as few lines as possible. */
export function textChanges(before: string, after: string): readonly TextChange[] {
  const [one, other] = [linesOf(before), linesOf(after)];
  const shorter = Math.min(one.length, other.length);
  let start = 0;
  while (start < shorter && one[start] === other[start]) start += 1;
  let end = 0;
  while (end < shorter - start && one.at(-1 - end) === other.at(-1 - end)) end += 1;
  const old = one.slice(start, one.length - end);
  const young = other.slice(start, other.length - end);

  const changes: TextChange[] = [];
  let [at, place] = [0, 0];
  for (const [same, sameThere] of [
    ...linesInBoth(old, young),
    [old.length, young.length] as const,
  ]) {
    if (same > at || sameThere > place)
      changes.push({
        at: start + at,
        before: old.slice(at, same),
        after: young.slice(place, sameThere),
      });
    [at, place] = [same + 1, sameThere + 1];
  }
  return changes;
}

/** Where the lines stand that both texts have, in the same order: as many as there can be. */
function linesInBoth(
  old: readonly string[],
  young: readonly string[],
): readonly (readonly [number, number])[] {
  if (old.length * young.length > MOST_CELLS) return [];
  const wide = young.length + 1;
  /** How many lines both have in common from these two on. */
  const common = new Uint16Array((old.length + 1) * wide);
  const from = (at: number, place: number) => common[at * wide + place] ?? 0;
  for (let at = old.length - 1; at >= 0; at -= 1)
    for (let place = young.length - 1; place >= 0; place -= 1)
      common[at * wide + place] =
        old[at] === young[place]
          ? from(at + 1, place + 1) + 1
          : Math.max(from(at + 1, place), from(at, place + 1));

  const both: [number, number][] = [];
  let [at, place] = [0, 0];
  while (from(at, place) > 0)
    if (old[at] === young[place]) {
      both.push([at, place]);
      [at, place] = [at + 1, place + 1];
    } else if (from(at + 1, place) >= from(at, place + 1)) at += 1;
    else place += 1;
  return both;
}

/** Lines that others took the place of one for one, each on its own, so that two people can correct neighbours. */
const oneByOne = ({ at, before, after }: TextChange): readonly TextChange[] =>
  before.length === after.length
    ? before.map((line, index) => ({
        ...{ at: at + index, before: [line], after: after.slice(index, index + 1) },
      }))
    : [{ at, before, after }];

/**
 * A text with what one or two people have changed in it, each without knowing of the other. Undefined if both have
 * changed the same lines in different ways, or if nobody can tell whose lines come first.
 */
export function textWith(
  text: string,
  ...people: readonly (readonly TextChange[])[]
): string | undefined {
  const lines = linesOf(text);
  const changes = people
    .flatMap((changed) => changed.flatMap(oneByOne))
    .toSorted((first, second) => first.at - second.at);
  const merged: (readonly string[])[] = [];
  let at = 0;
  let last: TextChange | undefined;
  for (const change of changes) {
    if (last && isSame(last, change)) continue;
    if (last && isInTheWay(last, change)) return undefined;
    merged.push(lines.slice(at, change.at), change.after);
    at = change.at + change.before.length;
    last = change;
  }
  return [...merged, lines.slice(at)].flat().join('\n');
}

const isSame = (one: TextChange, other: TextChange) =>
  one.at === other.at &&
  one.before.length === other.before.length &&
  one.after.length === other.after.length &&
  one.after.every((line, index) => line === other.after[index]);

/** Whether a change begins inside the one before it, or right after it while one of the two only adds lines. */
function isInTheWay(before: TextChange, after: TextChange): boolean {
  const end = before.at + before.before.length;
  const onlyAdds = before.before.length === 0 || after.before.length === 0;
  return after.at < end || (after.at === end && onlyAdds);
}
