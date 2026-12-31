/**
 * What a consent to a photograph is worth today. "overtaken": after it was given a picture was added to the item, which
 * nobody has agreed to, or somebody has taken theirs back. "ended": it has been taken back itself.
 */
export const WORTHS = ['stands', 'overtaken', 'ended'] as const;

export type Worth = (typeof WORTHS)[number];

export interface GivenConsent {
  readonly givenAt: Date;
  /** When it was taken back. */
  readonly endedAt: Date | null;
}

/** For one item, with those that have ended. A school photograph can have a hundred people. */
export const MOST_CONSENTS = 100;

/**
 * We do not write down whose consent is whose, so nobody but the contributor knows who is still missing. Once somebody has
 * changed their mind everybody who is left is asked again, or something has to be hidden: otherwise the consent of one
 * would open what another has just closed.
 */
export function worthOf(
  { givenAt, endedAt }: GivenConsent,
  {
    others,
    lastPicture,
  }: { readonly others: readonly GivenConsent[]; readonly lastPicture: Date | null },
): Worth {
  if (endedAt) return 'ended';
  const isOld =
    (lastPicture !== null && lastPicture > givenAt) ||
    others.some((other) => other.endedAt !== null && other.endedAt >= givenAt);
  return isOld ? 'overtaken' : 'stands';
}
