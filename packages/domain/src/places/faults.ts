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
