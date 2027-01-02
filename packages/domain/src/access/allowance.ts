/** What costs us something, and how much of it every member has. Nobody can buy more: see D9. */
export const ALLOWANCES = {
  /** Family trees of their own. */
  trees: 5,
  /** For photographs, books and recordings, just as they were sent. */
  gigabytes: 20,
} as const;

/** So many bytes make a gigabyte of these. */
export const GIBIBYTE = 1024 ** 3;

/** How many gigabytes one member can get instead of that, and for how many days if not for good. */
export const SPACE = { min: ALLOWANCES.gigabytes, max: 2000 } as const;
export const SPACE_DAYS = { min: 1, max: 3650 } as const;

export type AllowanceKind = keyof typeof ALLOWANCES;

/** More of it for one member, such as a village library that brings its whole collection. */
export interface Extra {
  readonly kind: AllowanceKind;
  /** Instead of what everybody has, not on top of it. */
  readonly amount: number;
  /** Null if it stays for good. */
  readonly until: Date | null;
}

/** How much a member may have now. An extra never makes it less than what everybody has. */
export function allowanceOf(kind: AllowanceKind, extras: readonly Extra[], now: Date): number {
  const amounts = extras
    .filter((extra) => extra.kind === kind && (extra.until === null || extra.until > now))
    .map(({ amount }) => amount);
  return Math.max(ALLOWANCES[kind], ...amounts);
}
