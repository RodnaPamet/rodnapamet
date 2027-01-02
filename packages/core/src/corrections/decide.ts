import {
  CORRECTIONS_AT_ONCE,
  Refusal,
  type CorrectionDecision,
  type CorrectionsWish,
  type WaitingCorrections,
} from '@rodnapamet/contracts';
import {
  lockPage,
  pageOf,
  rewritePage,
  standingNow,
  type PageOfSettlement,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { applied, may, type PlaceFacts } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { tell } from '../notifications/tell.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import { firstOf, mayDecide, PLACE, placeOf, wrongWith } from './page.ts';
import { changesOf, inAnswer } from './suggest.ts';

/**
 * What waits for whoever asks, the oldest first. Who wrote it our team sees, and nobody else: whoever
 * looks after a village knows the people there, and shall judge what is written and not by whom.
 */
export const listCorrections = (
  who: SignedIn,
  { settlement, after }: CorrectionsWish,
  { database, clock }: StaffTools,
): Promise<WaitingCorrections> =>
  database.withSystem('List the corrections that wait for a decision', async (tx) => {
    const now = clock.now();
    const standing = await standingNow(tx, who, now);
    const homes = homesOf(standing, settlement);
    if (homes?.length === 0) throw new Refusal('forbidden');
    const found = await tx.correction.findMany({
      where: { state: 'waiting', ...(homes && { settlement: { in: homes } }) },
      include: { place: { select: PLACE } },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: CORRECTIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, CORRECTIONS_AT_ONCE);
    const pages = await pagesOf(tx, new Set(shown.map(({ place }) => place.id)));
    return {
      corrections: shown.map(({ id, place, changes, source, sentAt, memberId }) => ({
        id,
        place: placeOf(place),
        sentAt: sentAt.toISOString(),
        changes: inAnswer(changes),
        source,
        fits: withChanges(pages.get(place.id), changes, now) !== undefined,
        isYours: memberId === who.member.id,
        member: may(standing, 'see_member') ? memberId : null,
      })),
      next,
    };
  });

/** The settlements for which somebody may decide, or undefined if that is all of them. */
function homesOf(
  standing: Awaited<ReturnType<typeof standingNow>>,
  wanted: string | undefined,
): string[] | undefined {
  if (wanted === undefined && may(standing, 'decide_correction', null)) return undefined;
  const homes = wanted === undefined ? (standing?.stewardOf ?? []) : [wanted];
  return homes.filter((home) => mayDecide(standing, home));
}

async function pagesOf(tx: SystemTransaction, settlements: ReadonlySet<string>) {
  const pages = new Map<string, PageOfSettlement | undefined>();
  for (const settlement of settlements) pages.set(settlement, await pageOf(tx, settlement));
  return pages;
}

/** The page as somebody wants it, or undefined if that no longer goes together with what it says. */
function withChanges(
  page: PageOfSettlement | undefined,
  written: unknown,
  now: Date,
): PlaceFacts | undefined {
  if (page === undefined) return undefined;
  const changes = changesOf(written);
  const wanted = applied(page.facts, changes);
  return wanted && wrongWith(changes, wanted, page, now).length === 0 ? wanted : undefined;
}

/** Puts what somebody has suggested on the page, or declines it. Of two who decide at once one is late. */
export const decideCorrection = (
  who: SignedIn,
  id: string,
  decision: CorrectionDecision,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Decide about a correction', async (tx) => {
    const now = clock.now();
    const about = await tx.correction.findUnique({ where: { id }, select: { settlement: true } });
    if (about) await lockPage(tx, about.settlement);
    // Whoever may not decide about it does not learn whether there is such a correction.
    const home = about?.settlement ?? null;
    await mustBeAllowed(tx, who, now, (standing) => may(standing, 'decide_correction', home));
    // Read again, because somebody else can have held the page until now.
    const correction = await tx.correction.findUnique({ where: { id } });
    if (correction === null) throw new Refusal('not_found');
    const { settlement, state, changes, source } = correction;
    if (state !== 'waiting') throw new Refusal('conflict');
    const isAccepted = decision.decision === 'accept';
    if (isAccepted) {
      const from = await pageOf(tx, settlement);
      const to = withChanges(from, changes, now);
      if (from === undefined || to === undefined) throw new Refusal('conflict');
      await rewritePage(tx, settlement, { from, to, reason: { source }, now });
    }
    await tx.correction.update({
      where: { id },
      data: {
        ...{
          state: isAccepted ? 'accepted' : 'declined',
          decidedAt: now,
          decidedBy: who.member.id,
        },
        ...(!isAccepted && { reason: decision.reason }),
      },
    });
    const action = isAccepted ? 'correction_accepted' : 'correction_declined';
    if (correction.memberId !== who.member.id) {
      await tell(tx, { memberId: correction.memberId, kind: action, about: { settlement } }, now);
    }
    await writeDown(database, who.member, { action, settlement });
  });
