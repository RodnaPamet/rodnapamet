import type { SettlementKind, SettlementStatus } from './catalogue.ts';
import { isAround } from './abroad.ts';
import { isBulgarianName } from './faults.ts';
import { kilometresBetween, type Point } from './near.ts';

/**
 * Places that members add have numbers from here on. No official register lists them, so what they
 * are called is ours to say, and a new edition of the list leaves them as they are.
 */
export const FIRST_OF_MEMBERS = 30_000;

export const isOfMembers = (settlement: number): boolean => settlement >= FIRST_OF_MEMBERS;

/** What has become of a place that members can add. One that was merged has a page already. */
export const MISSING_STATUSES = [
  'existing',
  'abandoned',
  'flooded',
] as const satisfies readonly SettlementStatus[];

/** So many missing places from one member can wait at the same time. */
export const MOST_WAITING_MISSING = 20;

/** The place that a member names as the nearest cannot be farther away than this, in kilometres. */
export const FARTHEST_NEIGHBOUR = 50;

/** A town, village, quarter or hamlet that our list does not have, as a member describes it. */
export interface MissingPlace {
  readonly name: string;
  readonly kind: SettlementKind;
  readonly status: (typeof MISSING_STATUSES)[number];
  readonly point: Point | null;
  readonly history: string | null;
  /** Where the member knows it from. */
  readonly source: string;
}

/** What of it cannot be right, as far as a machine can tell. */
export function wrongOfMissing(
  { name, status, point }: Pick<MissingPlace, 'name' | 'status' | 'point'>,
  near: Point | null,
): ('name' | 'point')[] {
  const isRight = {
    name: isBulgarianName(name),
    point:
      // Nobody finds an existing place that has no point.
      point === null
        ? status !== 'existing'
        : isAround(point) &&
          (near === null || kilometresBetween(point, near) <= FARTHEST_NEIGHBOUR),
  };
  return (['name', 'point'] as const).filter((part) => !isRight[part]);
}
