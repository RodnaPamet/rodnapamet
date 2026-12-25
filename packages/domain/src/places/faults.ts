export type Check = readonly [isRight: boolean, fault: string];

/** A sentence for each check that is not right. */
export function about(what: string, checks: readonly Check[]): string[] {
  return checks.flatMap(([isRight, fault]) => (isRight ? [] : [`${what} ${fault}.`]));
}

export function repeated<Item>(
  what: string,
  items: readonly Item[],
  keyOf: (item: Item) => string | undefined,
): string[] {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    const key = keyOf(item);
    if (key === undefined) return [];
    if (seen.has(key)) return [`${what} ${key} is there twice.`];
    seen.add(key);
    return [];
  });
}

// One alphabet each, because a Latin "o" in a Bulgarian name looks right and is never found.
const BULGARIAN_NAME = /^[А-Я][А-Яа-я]*(?:[ -]\(?[А-Яа-я]+\)?)*$/u;
const LATIN_NAME = /^[A-Z][A-Za-z]*(?:[ -]\(?[A-Za-z]+\)?)*$/u;

/** Whether a place could be called so on a Bulgarian map. */
export const isBulgarianName = (name: string): boolean => BULGARIAN_NAME.test(name);

export function inBothAlphabets(name: string, nameLatin: string): Check[] {
  return [
    [isBulgarianName(name), `has the name "${name}"`],
    [LATIN_NAME.test(nameLatin), `has the Latin name "${nameLatin}"`],
  ];
}
