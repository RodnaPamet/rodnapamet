import {
  Refusal,
  VERSIONS_AT_ONCE,
  type TextRestoration,
  type TextVersions,
  type TextVersionsWish,
} from '@rodnapamet/contracts';
import { standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { may, textChanges } from '@rodnapamet/domain';
import type { PageOfItem } from '../archive/published.ts';
import { writeDown } from '../audit.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import {
  changesInAnswer,
  holdPage,
  mayDecideOn,
  mustFindPage,
  mustHaveText,
  rewriteText,
  textAt,
  type PageOfFile,
} from './page.ts';

/**
 * Everything that has been written for a page, the latest first. Only those who decide about it see this: an older
 * version can hold what had to go.
 */
export const listTextVersions = (
  who: SignedIn,
  asked: PageOfItem,
  { before }: TextVersionsWish,
  { database, clock }: StaffTools,
): Promise<TextVersions> =>
  database.withSystem('List the versions of the text of a page', async (tx) => {
    const page = await mustFindPage(tx, asked);
    const standing = await standingNow(tx, who, clock.now());
    if (!mayDecideOn(standing, page.settlements)) throw new Refusal('forbidden');
    const found = await versionsOf(tx, page, before);
    const shown = found.slice(0, VERSIONS_AT_ONCE);
    const writers = may(standing, 'see_member')
      ? await writersOf(
          tx,
          page,
          shown.map(({ number }) => number),
        )
      : new Map<number, string>();
    return {
      versions: shown.map(({ number, madeAt, body, isChecked, restored }, index) => {
        const older = found[index + 1];
        return {
          ...{ number, madeAt: madeAt?.toISOString() ?? null, isChecked, restored },
          changes: older ? changesInAnswer(textChanges(older.body, body)) : [],
          // A correction that said nothing new belongs to a version that somebody else has made.
          member: madeAt && restored === null ? (writers.get(number) ?? null) : null,
        };
      }),
      next: found.length > shown.length ? (shown.at(-1)?.number ?? null) : null,
    };
  });

/** One more than is shown, to say what the last one has changed. The first one is what nobody has corrected yet. */
async function versionsOf(tx: SystemTransaction, at: PageOfFile, before: number | undefined) {
  const later = await tx.textVersion.findMany({
    where: {
      ...{ fileId: at.file, page: at.page },
      ...(before !== undefined && { number: { lt: before } }),
    },
    orderBy: { number: 'desc' },
    take: VERSIONS_AT_ONCE + 1,
  });
  const first = later.length > VERSIONS_AT_ONCE ? undefined : await textAt(tx, at, 1);
  return first && first.number < (before ?? Infinity)
    ? [...later, { ...first, madeAt: null, restored: null }]
    : later;
}

/** Whose correction made each of these versions, of those who are still members. */
async function writersOf(
  tx: SystemTransaction,
  { file: fileId, page }: PageOfFile,
  numbers: number[],
): Promise<ReadonlyMap<number, string>> {
  const found = await tx.textCorrection.findMany({
    where: { fileId, page, became: { in: numbers } },
    select: { became: true, memberId: true },
    // The first one has made it. Whoever says the same later finds it there.
    orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
    take: MOST_ALIKE,
  });
  return new Map(found.map(({ became, memberId }) => [Number(became), memberId]));
}
/** So many corrections of a few versions of one page are never there. */
const MOST_ALIKE = 1000;

/** Makes a text say again what it said in an older version. That is one version more, and hides none. */
export const restoreText = (
  who: SignedIn,
  asked: PageOfItem,
  { number, version }: TextRestoration,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Bring an older version of a text back', async (tx) => {
    const now = clock.now();
    const page = await holdPage(tx, asked);
    await mustBeAllowed(tx, who, now, (standing) => mayDecideOn(standing, page.settlements));
    const current = await mustHaveText(tx, page);
    if (current.number !== version) throw new Refusal('conflict');
    const older = await textAt(tx, page, number);
    if (!older) throw new Refusal('not_found');
    const { body, isChecked } = older;
    const became = await rewriteText(tx, page, current, { body, isChecked, restored: number, now });
    if (became === version) throw new Refusal('conflict');
    await writeDown(database, who.member, { action: 'text_restored', item: page.item.id });
  });
