import { randomUUID } from 'node:crypto';
import { Refusal, type ReviewDecision } from '@rodnapamet/contracts';
import { holdMember, lockItem, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { ACCEPTED_BEFORE_TRUST, checksFor, isExplained } from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { isStoodBehind } from '../archive/givers.ts';
import { interviewOf } from '../archive/interview.ts';
import { moveItem } from '../archive/move.ts';
import { reasonsFor } from '../archive/reasons.ts';
import { refusal } from '../archive/refusal.ts';
import { writeDown } from '../audit.ts';
import { give } from '../grants.ts';
import type { StaffTools } from '../staff.ts';
import { findTaken, notBefore, type WaitingItem } from './item.ts';

type Wish<Decision extends ReviewDecision['decision']> = Extract<
  ReviewDecision,
  { readonly decision: Decision }
>;

/**
 * Publishes an item that this member of our team has taken, or sends it back to its contributor, who reads why. What our
 * team sends back is looked at again when it comes the next time, whoever sends it.
 */
export async function decideReview(
  who: SignedIn,
  id: string,
  wish: ReviewDecision,
  { database, clock }: StaffTools,
): Promise<void> {
  await database.withSystem('Decide about an item that waits for a review', async (tx) => {
    const now = clock.now();
    await holdContributor(tx, id);
    await lockItem(tx, id);
    const item = await findTaken(tx, who, id, now);
    const decided = { decidedBy: who.member.id, decidedAt: now };
    const what =
      wish.decision === 'publish'
        ? await publish(tx, item, wish, now)
        : await sendBack(tx, item, wish, now);
    await tx.itemDecision.createMany({
      data: { id: randomUUID(), itemId: id, memberId: item.memberId, ...decided, ...what },
    });
    await tx.itemReview.deleteMany({ where: { itemId: id } });
  });
  const action = wish.decision === 'publish' ? 'item_published' : 'item_sent_back';
  await writeDown(database, who.member, { action, item: id });
}

/** Before the item, in the order in which a profile is deleted with all that belongs to it. */
async function holdContributor(tx: SystemTransaction, id: string): Promise<void> {
  const item = await tx.archiveItem.findUnique({ where: { id }, select: { memberId: true } });
  if (item) await holdMember(tx, { id: item.memberId });
}

async function publish(
  tx: SystemTransaction,
  { id, memberId, watched }: WaitingItem,
  { checked }: Wish<'publish'>,
  now: Date,
) {
  const content = await contentOf(tx, { id });
  if (!content || !(await isAgreed(tx, id, content.giver, now))) throw new Refusal('conflict');
  const reasons = await reasonsFor(tx, { id, memberId, watched, content }, now);
  const checks = checksFor(content.facts.kind, reasons);
  if (checks.some((check) => !checked.includes(check))) throw refusal(['checked']);
  await moveItem(tx, 'team', { id, to: 'published', now });
  await trust(tx, memberId, now);
  return { outcome: 'published' as const, checks: [...checks] };
}

/**
 * Whether everybody whose word counts still agrees: whoever has given it to the contributor, and whoever speaks in it,
 * who also had their days to think again.
 */
async function isAgreed(
  tx: SystemTransaction,
  id: string,
  giver: string | null,
  now: Date,
): Promise<boolean> {
  const interview = await interviewOf(tx, id);
  const earliest = notBefore(interview);
  return (
    (await isStoodBehind(tx, giver)) &&
    (interview?.speakers ?? []).every(({ consent }) => consent?.worth === 'stands') &&
    (earliest === null || earliest <= now)
  );
}

async function sendBack(
  tx: SystemTransaction,
  { id }: WaitingItem,
  { reasons, words }: Wish<'send_back'>,
  now: Date,
) {
  if (!isExplained(reasons, words)) throw refusal(['words']);
  await tx.archiveItem.updateMany({ where: { id }, data: { watched: true } });
  await moveItem(tx, 'team', { id, to: 'draft', now });
  return { outcome: 'sent_back' as const, reasons: [...new Set(reasons)], words };
}

/**
 * Whoever has brought some items that we have published needs nobody to look at the next ones, except those that are
 * always looked at (decision D4). If we have once taken that back, only we can give it again.
 */
async function trust(tx: SystemTransaction, memberId: string, now: Date): Promise<void> {
  const accepted = await tx.archiveItem.count({ where: { memberId, state: 'published' } });
  const given = await tx.roleGrant.count({ where: { memberId, role: 'trusted' } });
  if (accepted < ACCEPTED_BEFORE_TRUST || given > 0) return;
  await give(tx, { memberId, role: 'trusted', settlement: null }, null, now);
}
