import { randomUUID } from 'node:crypto';
import { Refusal, type ReviewDecision } from '@rodnapamet/contracts';
import { lockItem, NOBODY, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { ACCEPTED_BEFORE_TRUST, checksFor, isExplained } from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { isStoodBehind } from '../archive/givers.ts';
import { interviewOf } from '../archive/interview.ts';
import { moveItem } from '../archive/move.ts';
import { reasonsFor } from '../archive/reasons.ts';
import { refusal } from '../archive/refusal.ts';
import { isInWork } from '../archive/work.ts';
import { writeDown } from '../audit.ts';
import { give } from '../grants.ts';
import { tell } from '../notifications/tell.ts';
import type { StaffTools } from '../staff.ts';
import { findTaken, holdContributor, notBefore, type SentItem } from './item.ts';
import { endTakedown, remove } from './takedown.ts';

type Wish<Decision extends ReviewDecision['decision']> = Extract<
  ReviewDecision,
  { readonly decision: Decision }
>;

const ACTS = {
  publish: 'item_published',
  send_back: 'item_sent_back',
  remove: 'item_removed',
} as const;

/**
 * Publishes an item that this member of our team has taken, or sends it back to its contributor, who reads why. What our
 * team sends back is looked at again when it comes the next time, whoever sends it. What another one of us has taken
 * down can also be removed for good.
 */
export async function decideReview(
  who: SignedIn,
  id: string,
  wish: ReviewDecision,
  { database, clock }: StaffTools,
): Promise<void> {
  const act = { action: ACTS[wish.decision], item: id } as const;
  await database.withSystem('Decide about an item that waits for a review', async (tx) => {
    const now = clock.now();
    await holdContributor(tx, id);
    await lockItem(tx, id);
    const item = await findTaken(tx, who, id, now);
    await tx.itemReview.deleteMany({ where: { itemId: id } });
    if (wish.decision === 'remove') {
      await remove(tx, who, item, now);
      // What cannot be written down does not happen, because nobody can undo it.
      await writeDown(database, who.member, act);
      return;
    }
    const decided = { decidedBy: who.member.id, decidedAt: now };
    const what =
      wish.decision === 'publish'
        ? await publish(tx, item, wish, now)
        : await sendBack(tx, item, wish, now);
    await tx.itemDecision.createMany({
      data: { id: randomUUID(), itemId: id, memberId: item.memberId, ...decided, ...what },
    });
    await endTakedown(tx, id, now);
    const kind = wish.decision === 'publish' ? 'item_published' : 'item_sent_back';
    await tell(tx, { memberId: item.memberId, kind, about: { itemId: id } }, now);
  });
  if (wish.decision !== 'remove') await writeDown(database, who.member, act);
}

async function publish(
  tx: SystemTransaction,
  { id, memberId, watched }: SentItem,
  { checked }: Wish<'publish'>,
  now: Date,
) {
  const content = await contentOf(tx, { id });
  if (!content || !(await isAgreed(tx, id, content.giver, now))) throw new Refusal('conflict');
  const { kind } = content.facts;
  if (await isInWork(tx, { id, kind })) throw new Refusal('conflict');
  const reasons = await reasonsFor(tx, { id, memberId, watched, content }, now);
  const checks = checksFor(kind, reasons);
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
  { id, memberId }: SentItem,
  { reasons, words }: Wish<'send_back'>,
  now: Date,
) {
  // Its contributor has left us, so nobody would read why or change it.
  if (memberId === NOBODY) throw new Refusal('conflict');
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
  if (memberId === NOBODY) return;
  const accepted = await tx.archiveItem.count({ where: { memberId, state: 'published' } });
  const given = await tx.roleGrant.count({ where: { memberId, role: 'trusted' } });
  if (accepted < ACCEPTED_BEFORE_TRUST || given > 0) return;
  await give(tx, { memberId, role: 'trusted', settlement: null }, null, now);
}
