/** What one tree adds to a number that everybody may see, such as how many Петровци a village had. */
export interface CountedTree {
  /** Those who joined their trees, also through others, know the same people and count as one. */
  readonly circle: string;
  /** Whether we know that the owner is somebody of flesh and blood. */
  readonly isVerified: boolean;
  /** The dead who belong to what is counted. One person has the same id in every tree. */
  readonly deceased: readonly string[];
}

const LEAST_PEOPLE = 10;
const LEAST_CIRCLES = 3;

/**
 * The only way from trees to a number for everybody. A small number would tell about people instead of a
 * place, so there is none before many people from several families stand behind it. It is rounded down,
 * because an exact one would show who was added since the last time.
 */
export function publicTotal(trees: Iterable<CountedTree>): number | undefined {
  const counted = [...trees].filter(
    ({ isVerified, deceased }) => isVerified && deceased.length > 0,
  );
  const circles = new Set(counted.map(({ circle }) => circle));
  const people = new Set(counted.flatMap(({ deceased }) => deceased)).size;
  return circles.size < LEAST_CIRCLES || people < LEAST_PEOPLE ? undefined : roundedDown(people);
}

/** To its first two digits, and to a ten at the least: 19 becomes 10, and 1234 becomes 1200. */
function roundedDown(count: number): number {
  const step = Math.max(10, 10 ** (String(count).length - 2));
  return Math.floor(count / step) * step;
}

/** The day that public numbers are from: the first of the quarter. In between they stay as they are. */
export const countedOn = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3));
