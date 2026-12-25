import { regionOf, type Catalogue } from '@rodnapamet/domain';

/** Longer lists say how many more there are. */
const LONGEST_LIST = 40;

/** What changes from one catalogue to the next, for a person to read before anything is written. */
export function differenceOf(before: Catalogue | undefined, after: Catalogue): string {
  const compared = [
    compare('Regions', before?.regions ?? [], after.regions, ({ code }) => code),
    compare(
      'Municipalities',
      before?.municipalities ?? [],
      after.municipalities,
      ({ code }) => code,
    ),
    compare('Settlements', before?.settlements ?? [], after.settlements, ({ id }) => String(id)),
  ];
  return [
    `Valid on ${after.validOn}${before === undefined ? '' : ` (before: ${before.validOn})`}.`,
    ...compared,
    totals(after),
  ].join('\n');
}

interface Named {
  readonly name: string;
}

/** What came, changed and went, one line for each. */
export function compare<Item extends Named>(
  what: string,
  before: readonly Item[],
  after: readonly Item[],
  keyOf: (item: Item) => string,
): string {
  const old = new Map(before.map((item) => [keyOf(item), item]));
  const added: string[] = [];
  const changed: string[] = [];
  for (const item of after) {
    const key = keyOf(item);
    const was = old.get(key);
    old.delete(key);
    if (was === undefined) added.push(`+ ${key} ${item.name}`);
    else {
      const changes = changesOf(was, item);
      if (changes.length > 0) changed.push(`~ ${key} ${was.name}: ${changes.join(', ')}`);
    }
  }
  const removed = [...old].map(([key, { name }]) => `- ${key} ${name}`);
  const counts = `${added.length} new, ${changed.length} changed, ${removed.length} gone`;
  return [
    `${what}: ${after.length} (${counts})`,
    ...[removed, changed, added].flatMap(shortened),
  ].join('\n');
}

function changesOf(was: object, is: object): string[] {
  const old = new Map(Object.entries(was) as [string, string | number][]);
  const now = new Map(Object.entries(is) as [string, string | number][]);
  const keys = new Set([...old.keys(), ...now.keys()]);
  return [...keys]
    .filter((key) => old.get(key) !== now.get(key))
    .map((key) => `${key} ${String(old.get(key) ?? 'none')} → ${String(now.get(key) ?? 'none')}`);
}

function shortened(lines: readonly string[]): string[] {
  const shown = lines.slice(0, LONGEST_LIST).map((line) => `  ${line}`);
  const rest = lines.length - shown.length;
  return rest > 0 ? [...shown, `  … and ${rest} more`] : shown;
}

function totals({ regions, settlements }: Catalogue): string {
  const existing = settlements.filter(({ status }) => status === 'existing');
  const ofRegion = countBy(existing, ({ municipality }) => regionOf(municipality));
  return [
    `Existing settlements: ${existing.length} (${inWords(countBy(existing, ({ kind }) => kind))})`,
    `Former settlements: ${settlements.length - existing.length}`,
    `By region: ${regions.map(({ code, name }) => `${name} ${ofRegion.get(code) ?? 0}`).join(', ')}`,
  ].join('\n');
}

/** Like "town 257, village 4999". */
export const inWords = (counts: ReadonlyMap<string, number>) =>
  [...counts].map(([kind, count]) => `${kind} ${count}`).join(', ');

export function countBy<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
