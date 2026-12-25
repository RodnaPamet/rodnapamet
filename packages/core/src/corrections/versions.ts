import {
  Refusal,
  VERSIONS_AT_ONCE,
  type PlaceVersions,
  type RestorationWish,
  type VersionsWish,
} from '@rodnapamet/contracts';
import { lockPage, rewritePage, type SignedIn } from '@rodnapamet/db';
import { differences, type PlaceFacts } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import { mayDecide, mustHavePage } from './page.ts';

/**
 * Everything that a page has said, the latest first. Only those who decide about it see this: an older
 * version can hold what had to go.
 */
export const listVersions = (
  who: SignedIn,
  settlement: string,
  { before }: VersionsWish,
  { database, clock }: StaffTools,
): Promise<PlaceVersions> =>
  database.withSystem('List the versions of a page', async (tx) => {
    await mustBeAllowed(tx, who, clock.now(), (standing) => mayDecide(standing, settlement));
    const found = await tx.settlementVersion.findMany({
      where: { settlement, ...(before !== undefined && { number: { lt: Number(before) } }) },
      orderBy: { number: 'desc' },
      take: VERSIONS_AT_ONCE + 1,
    });
    const shown = found.slice(0, VERSIONS_AT_ONCE);
    return {
      versions: shown.map(({ number, madeAt, content, source, restored }) => ({
        number,
        madeAt: madeAt.toISOString(),
        facts: content as unknown as PlaceVersions['versions'][number]['facts'],
        source,
        restored,
      })),
      next: found.length > shown.length ? (shown.at(-1)?.number ?? null) : null,
    };
  });

/** Makes a page say again what it said in an older version. That is one version more, and hides none. */
export const restoreVersion = (
  who: SignedIn,
  settlement: string,
  { number, version }: RestorationWish,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Bring an older version of a page back', async (tx) => {
    const now = clock.now();
    await lockPage(tx, settlement);
    await mustBeAllowed(tx, who, now, (standing) => mayDecide(standing, settlement));
    const from = await mustHavePage(tx, settlement);
    const older = await tx.settlementVersion.findUnique({
      where: { settlement_number: { settlement, number } },
    });
    if (older === null) throw new Refusal('not_found');
    const { point, ...facts } = older.content as unknown as PlaceFacts;
    const to = {
      ...facts,
      // Since then people can have come back to a place of which nobody knew where it was.
      point: point ?? (from.status === 'existing' ? from.facts.point : null),
    };
    const isTheSame = Object.keys(differences(from.facts, to)).length === 0;
    if (from.version !== version || isTheSame) throw new Refusal('conflict');
    await rewritePage(tx, settlement, { from, to, reason: { restored: number }, now });
    await writeDown(database, who.member, { action: 'page_restored', settlement });
  });
