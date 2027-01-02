import { randomUUID } from 'node:crypto';
import type { RecognitionDecision, RecognitionWish } from '@rodnapamet/contracts';
import { openPublicItem } from '../../src/archive/index.ts';
import {
  answerRecognition,
  decideRecognition,
  listOwnRecognitions,
  listRecognitions,
  listRecognitionsToDecide,
  openRecognition,
  recogniseSomebody,
  takeRecognitionBack,
} from '../../src/recognitions/index.ts';
import { reviews } from '../reviews/tools.ts';

/** Whom Gergana sees second from the left. */
export const SAID = {
  ...{ name: 'Рада Измислена', bornIn: 1931, diedIn: 2009 },
  ...{ x: 320, y: 410, knownFrom: 'relative' },
} as const satisfies Omit<RecognitionWish, 'id'>;

export const YES = { isConfirmed: true, knownFrom: 'known' } as const;

/** A photograph of Boyan that everybody sees, and Gergana, who knows somebody in it. */
export async function picture() {
  const all = await reviews();
  const { iva, boyan, staff, database, tools, clock } = all;
  const session = await staff.join('gergana@example.bg');
  const { member } = await staff.signedIn(session);
  const gergana = { session, id: member.id, now: () => staff.signedIn(session) };
  type Somebody = typeof gergana;

  const show = async (changes: Parameters<typeof all.waiting>[0] = {}) => {
    const id = await all.waiting(changes);
    await all.take(iva, id);
    await all.publish(iva, id);
    return id;
  };
  const item = await show();
  const recognise = async (
    changes: Partial<RecognitionWish> = {},
    who: Somebody = gergana,
    of = item,
  ) => {
    const wish = { ...SAID, id: randomUUID(), ...changes };
    await recogniseSomebody(await who.now(), of, wish, tools);
    return wish.id;
  };
  return {
    ...{ ...all, gergana, item, show, recognise },
    own: async (who: Somebody = gergana, of = item) =>
      (await listOwnRecognitions(await who.now(), of, tools)).recognitions,
    takeBack: async (id: string, who: Somebody = gergana, of = item) =>
      takeRecognitionBack(await who.now(), { item: of, id }, tools),
    toAnswer: async (who: Somebody = boyan, after?: string) =>
      listRecognitions(await who.now(), { after }, tools),
    answer: async (id: string, isRight: boolean, who: Somebody = boyan) => {
      clock.advance(1);
      await answerRecognition(await who.now(), { id, isRight }, tools);
    },
    toDecide: async (who: Somebody = iva, after?: string) =>
      listRecognitionsToDecide(await who.now(), { after }, tools),
    openIt: async (id: string, who: Somebody = iva) => openRecognition(await who.now(), id, tools),
    decideOn: async (id: string, decision: RecognitionDecision = YES, who: Somebody = iva) => {
      clock.advance(1);
      await decideRecognition(await who.now(), { id, ...decision }, tools);
    },
    /** The people whom everybody finds in the item. */
    shown: async () => (await openPublicItem(item, tools))?.mentions,
    /** What members have heard about this, oldest first. */
    news: async () =>
      (
        await database.admin.query<{ member_id: string; kind: string; item_id: string }>(
          `SELECT member_id, kind, item_id FROM notification WHERE kind::text LIKE '%recogni%'
           ORDER BY created_at, id`,
        )
      ).rows,
    /** What our record says about it. */
    record: async () =>
      (
        await database.admin.query<Record<string, string | null>>(
          `SELECT member_id, action, subject_id, reason FROM audit_log WHERE action LIKE 'recognition%'
           ORDER BY created_at, id`,
        )
      ).rows,
  };
}
