/** What kind of place a settlement is. The first three are those that the state counts as settlements. */
export const SETTLEMENT_KINDS = [
  'town',
  'village',
  'monastery',
  'hamlet',
  'huts',
  'resort',
  'quarter',
] as const;
export type SettlementKind = (typeof SETTLEMENT_KINDS)[number];

/** What became of a settlement: it is still one, belongs to another now, or nobody lives there. */
export const SETTLEMENT_STATUSES = ['existing', 'merged', 'abandoned', 'flooded'] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export interface Region {
  /** Three letters that the state gave it. */
  readonly code: string;
  readonly name: string;
  readonly nameLatin: string;
  /** Its name in the address of its page, which has been the same since the old site. */
  readonly slug: string;
}

export interface Municipality {
  /** The letters of its region and two digits. */
  readonly code: string;
  readonly name: string;
  readonly nameLatin: string;
}

export interface Settlement {
  /** Ours. It is part of the address of a page, so it never changes and is never given again. */
  readonly id: number;
  /** The five digits of the state's register. Not every place has them. */
  readonly ekatte?: string;
  readonly name: string;
  readonly nameLatin: string;
  readonly kind: SettlementKind;
  /** The code of the municipality in which its land lies today. */
  readonly municipality: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: SettlementStatus;
  /** The id of the settlement to which it belongs now, if it was merged. */
  readonly mergedInto?: number;
}

/** The regions, municipalities and settlements of Bulgaria. */
export interface Catalogue {
  /** The day on which the state's register looked like this. */
  readonly validOn: string;
  readonly regions: readonly Region[];
  readonly municipalities: readonly Municipality[];
  readonly settlements: readonly Settlement[];
}

/** The region of a municipality is written in its code. */
export function regionOf(municipality: string): string {
  return municipality.slice(0, 3);
}

/**
 * The list numbers its settlements up to here. Places that members add get higher numbers, so that a
 * new village of the state never takes the number of one of theirs.
 */
const LAST_LISTED = 9_999;

/** A little wider than Bulgaria. Coordinates in the wrong order are far outside. */
const BULGARIA = { south: 41.2, north: 44.3, west: 22.3, east: 28.7 };

// One alphabet each, because a Latin "o" in a Bulgarian name looks right and is never found.
const BULGARIAN_NAME = /^[А-Я][А-Яа-я]*(?:[ -]\(?[А-Яа-я]+\)?)*$/u;
const LATIN_NAME = /^[A-Z][A-Za-z]*(?:[ -]\(?[A-Za-z]+\)?)*$/u;

/** What is wrong with a catalogue, one sentence for each fault. */
export function faultsOf({ regions, municipalities, settlements }: Catalogue): string[] {
  const regionCodes = new Set(regions.map(({ code }) => code));
  const municipalityCodes = new Set(municipalities.map(({ code }) => code));
  const statuses = new Map(settlements.map(({ id, status }) => [id, status]));
  return [
    ...repeated('Region', regions, ({ code }) => code),
    ...repeated('Address', regions, ({ slug }) => slug),
    ...repeated('Municipality', municipalities, ({ code }) => code),
    ...repeated('Settlement', settlements, ({ id }) => String(id)),
    ...repeated('EKATTE', settlements, ({ ekatte }) => ekatte),
    ...regions.flatMap(({ code, name, nameLatin, slug }) =>
      about(`Region ${code}`, [
        [/^[A-Z]{3}$/u.test(code), 'has a code that is not three letters'],
        [/^[a-z]+(?:-[a-z]+)*$/u.test(slug), `has the address "${slug}"`],
        ...namesOf(name, nameLatin),
      ]),
    ),
    ...municipalities.flatMap(({ code, name, nameLatin }) =>
      about(`Municipality ${code}`, [
        [/^[A-Z]{3}\d{2}$/u.test(code), 'has a code that is not three letters and two digits'],
        [regionCodes.has(regionOf(code)), 'is in no region'],
        ...namesOf(name, nameLatin),
      ]),
    ),
    ...settlements.flatMap((settlement) =>
      about(`Settlement ${settlement.id}`, [
        [
          Number.isInteger(settlement.id) && settlement.id > 0 && settlement.id <= LAST_LISTED,
          `has an id that is not between 1 and ${LAST_LISTED}`,
        ],
        [/^\d{5}$/u.test(settlement.ekatte ?? '00000'), 'has an EKATTE that is not five digits'],
        [municipalityCodes.has(settlement.municipality), 'is in no municipality'],
        [isInBulgaria(settlement), 'lies outside Bulgaria'],
        [belongs(settlement, statuses), 'does not say where it belongs now'],
        ...namesOf(settlement.name, settlement.nameLatin),
      ]),
    ),
  ];
}

type Check = readonly [isRight: boolean, fault: string];

function about(what: string, checks: readonly Check[]): string[] {
  return checks.flatMap(([isRight, fault]) => (isRight ? [] : [`${what} ${fault}.`]));
}

function namesOf(name: string, nameLatin: string): Check[] {
  return [
    [BULGARIAN_NAME.test(name), `has the name "${name}"`],
    [LATIN_NAME.test(nameLatin), `has the Latin name "${nameLatin}"`],
  ];
}

function isInBulgaria({ latitude, longitude }: Settlement): boolean {
  const { south, north, west, east } = BULGARIA;
  return latitude > south && latitude < north && longitude > west && longitude < east;
}

/** Only a merged settlement belongs to another, and that one still exists. */
function belongs(
  { status, mergedInto }: Settlement,
  statuses: ReadonlyMap<number, SettlementStatus>,
): boolean {
  if (status !== 'merged') return mergedInto === undefined;
  return statuses.get(mergedInto ?? 0) === 'existing';
}

function repeated<Item>(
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
