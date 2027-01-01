/** Which columns of a settlement tell in which region it lies. */
export const REGION = {
  area: { select: { whole: { select: { kind: true, slug: true } } } },
} as const;

interface Settled {
  readonly area: {
    readonly whole: { readonly kind: string; readonly slug: string | null } | null;
  } | null;
}

/** The region of a settlement by its name in addresses. Nothing for one beyond the border, which lies in a land. */
export function regionIn(settlement: Settled | null | undefined): string | null {
  const whole = settlement?.area?.whole;
  return whole?.kind === 'region' ? whole.slug : null;
}
