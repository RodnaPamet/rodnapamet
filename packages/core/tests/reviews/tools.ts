import type { CoverWish, ReviewDecision, TakedownWish } from '@rodnapamet/contracts';
import { WRITTEN, type ReturnReason, type ReviewCheck, type ReviewName } from '@rodnapamet/domain';
import { listTakedowns, sendItem, type ItemDraft } from '../../src/archive/index.ts';
import {
  coverInReview,
  decideReview,
  giveBackReview,
  listReviews,
  openReview,
  readReviewed,
  takeDown,
  takeReview,
  wayToReviewed,
} from '../../src/reviews/index.ts';
import { testLinks } from '../../src/testing/index.ts';
import { archive, fileArchive, recordingArchive, type World } from '../archive/tools.ts';
import { team } from '../console/tools.ts';

export const FACES: readonly number[] = [400, 200, 300];

/** Why one of us takes something down. */
export const WHY: Omit<TakedownWish, 'item'> = {
  ...{ ground: 'law', cause: 'report' },
  explanation: 'Снимката е от книга, която още не е свободна. {Виж стр. 12}',
};

/** Our team, and Boyan, who brings things to the archive. */
async function desk<Archive extends Awaited<ReturnType<typeof archive>>>(
  open: (world: World) => Promise<Archive>,
) {
  const staff = await team();
  const { database, clock, ana, iva, boyan } = staff;
  const { member } = await boyan.now();
  const shelf = await open({ database, clock, ana: member });
  const tools = { ...staff.tools, links: testLinks };
  type Somebody = typeof ana;

  /** Our programs have looked at its files, and one of us has to look at it now. */
  const send = async (id: string, sender = member) => {
    await sendItem(sender, id, tools);
    await shelf.move(id, 'server', 'processing');
    await shelf.move(id, 'server', 'in_review');
    return id;
  };
  /** A photograph of Boyan that waits for a review. If people of today are on it, their faces are covered. */
  const waiting = async (changes: Partial<ItemDraft> = {}) => {
    const id = await shelf.begin(changes);
    await database.admin.query(
      `UPDATE archive_file SET state = 'ready', checked_at = touched_at, width = 1200, height = 800,
         hidden = $2, veiled = $2, reading = CASE WHEN $3 THEN 'done'::reading_state END
       WHERE item_id = $1`,
      [
        id,
        changes.showsLiving === true ? FACES : [],
        changes.kind !== undefined && WRITTEN.includes(changes.kind),
      ],
    );
    return send(id);
  };
  const take = async (who: Somebody, id: string) => takeReview(await who.now(), id, tools);
  const decide = async (who: Somebody, id: string, wish: ReviewDecision) =>
    decideReview(await who.now(), id, wish, tools);
  const publish = async (
    who: Somebody,
    id: string,
    checked: readonly ReviewCheck[] = ['words', 'pictures', 'living', 'rights'],
  ) => decide(who, id, { decision: 'publish', checked: [...checked] });
  const sendBack = async (
    who: Somebody,
    id: string,
    reasons: readonly ReturnReason[] = ['facts_unclear'],
    words: string | null = null,
  ) => decide(who, id, { decision: 'send_back', reasons: [...reasons], words });

  return {
    ...{ ana, iva, boyan, member, staff, shelf, tools, database, clock },
    ...{ send, waiting, take, decide, publish, sendBack },
    cover: async (who: Somebody, id: string, wish: Partial<CoverWish>) => {
      const nothing = { hidden: [], muted: [], reason: 'living_person' } as const;
      await coverInReview(await who.now(), id, { ...nothing, ...wish }, tools);
    },
    list: async (who: Somebody, after?: string) => listReviews(await who.now(), { after }, tools),
    hidden: async (who: Somebody) => listReviews(await who.now(), { which: 'hidden' }, tools),
    takeDown: async (who: Somebody, item: string, why: Partial<TakedownWish> = {}) =>
      takeDown(await who.now(), { item, ...WHY, ...why }, tools),
    remove: async (who: Somebody, id: string) => decide(who, id, { decision: 'remove' }),
    takedowns: async (of = member) => listTakedowns(of, tools),
    giveBack: async (who: Somebody, id: string) => giveBackReview(await who.now(), id, tools),
    open: async (who: Somebody, id: string) => openReview(await who.now(), id, tools),
    look: async (who: Somebody, id: string, file: string, name: ReviewName, page?: number) =>
      (await wayToReviewed(await who.now(), { id, file, name, page }, tools)).address,
    read: async (who: Somebody, id: string, file: string, page: number) =>
      readReviewed(await who.now(), { id, file, page }, tools),
    /** What the record says that our team has done with items. */
    acts: async () =>
      (
        await database.admin.query<{ action: string; item: string; by: string }>(
          `SELECT action, subject_id AS item, member_id AS by FROM audit_log
           WHERE action LIKE ANY ('{item%,report%,review%}') ORDER BY created_at, id`,
        )
      ).rows,
    stateOf: async (id: string) => (await shelf.row(id))?.['state'],
  };
}

export const reviews = () => desk(archive);
export const reviewsOfTalks = () => desk(recordingArchive);
export const reviewsOfFiles = () => desk(fileArchive);
