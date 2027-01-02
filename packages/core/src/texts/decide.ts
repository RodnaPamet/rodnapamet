import {
  CORRECTIONS_AT_ONCE,
  Refusal,
  type CorrectionDecision,
  type TextCorrectionsWish,
  type WaitingTextCorrections,
} from '@rodnapamet/contracts';
import {
  filesToRead,
  lockTexts,
  standingNow,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { may, MOST_FILES, type Standing } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { firstOf, mayDecide } from '../corrections/page.ts';
import { tell, type News } from '../notifications/tell.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import { withCorrection } from './correct.ts';
import {
  changesInAnswer,
  ITEM,
  mayDecideOn,
  mustHaveText,
  rewriteText,
  soundOf,
  textNow,
  type PartOfSound,
} from './page.ts';

/**
 * What waits for whoever asks, the oldest first. As with the pages of settlements, only our team sees who wrote it.
 * What is about an item that nobody can see at the moment waits until it comes back.
 */
export const listTextCorrections = (
  who: SignedIn,
  { after }: TextCorrectionsWish,
  { database, clock }: StaffTools,
): Promise<WaitingTextCorrections> =>
  database.withSystem('List the corrections of texts that wait for a decision', async (tx) => {
    const standing = await standingNow(tx, who, clock.now());
    const homes = homesOf(standing);
    if (homes?.length === 0) throw new Refusal('forbidden');
    const found = await tx.textCorrection.findMany({
      where: {
        state: 'waiting',
        text: {
          file: {
            item: {
              state: 'published',
              ...(homes && { settlements: { some: { settlement: { in: homes } } } }),
            },
          },
        },
      },
      include: { text: { select: { file: { select: { item: { select: ITEM } } } } } },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: CORRECTIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, CORRECTIONS_AT_ONCE);
    const corrections: WaitingTextCorrections['corrections'] = [];
    for (const correction of shown) {
      const { id, memberId, fileId, page, sentAt, isWhole, changes } = correction;
      const { item } = correction.text.file;
      const at = { file: fileId, page };
      const text = await textNow(tx, at);
      corrections.push({
        ...{ id, item: { id: item.id, title: item.title ?? '' } },
        ...(await placeIn(tx, item.id, at)),
        ...{ sentAt: sentAt.toISOString(), changes: changesInAnswer(changes), isWhole },
        fits: text !== undefined && (await withCorrection(tx, at, text, correction)) !== undefined,
        isYours: memberId === who.member.id,
        member: may(standing, 'see_member') ? memberId : null,
      });
    }
    return { corrections, next };
  });

/** The settlements for which somebody may decide, or undefined if that is all of them. */
const homesOf = (standing: Standing | undefined): string[] | undefined =>
  may(standing, 'decide_correction', null)
    ? undefined
    : (standing?.stewardOf ?? []).filter((home) => mayDecide(standing, home));

/** The number of a page in the whole item, and where one hears it if that is a recording. */
async function placeIn(
  tx: SystemTransaction,
  item: string,
  { file, page }: { readonly file: string; readonly page: number },
): Promise<{ readonly number: number; readonly sound: PartOfSound | null }> {
  const files = await filesToRead(tx, item, MOST_FILES);
  const found = files.find((each) => each.file === file);
  return { number: (found?.first ?? 1) + page - 1, sound: found ? soundOf(found, page) : null };
}

/** Puts what somebody has corrected into the text, or declines it. Of two who decide at once one is late. */
export const decideTextCorrection = (
  who: SignedIn,
  id: string,
  decision: CorrectionDecision,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Decide about a correction of a text', async (tx) => {
    const now = clock.now();
    const asked = await tx.textCorrection.findUnique({ where: { id }, select: ABOUT });
    if (asked) await lockTexts(tx, asked.fileId);
    const settlements = asked?.text.file.item.settlements ?? [];
    // Whoever may not decide about it does not learn whether there is such a correction.
    await mustBeAllowed(tx, who, now, (standing) =>
      mayDecideOn(
        standing,
        settlements.map(({ settlement }) => settlement),
      ),
    );
    // Read again, because somebody else can have held the page until now.
    const correction = await tx.textCorrection.findUnique({
      where: { id },
      include: {
        text: { select: { file: { select: { item: { select: { ...ITEM, memberId: true } } } } } },
      },
    });
    const item = correction?.text.file.item;
    if (!correction || item?.state !== 'published') throw new Refusal('not_found');
    if (correction.state !== 'waiting') throw new Refusal('conflict');

    const at = { file: correction.fileId, page: correction.page };
    const decided = { decidedAt: now, decidedBy: who.member.id };
    if (decision.decision === 'accept') {
      const current = await mustHaveText(tx, at);
      const next = await withCorrection(tx, at, current, correction);
      if (!next) throw new Refusal('conflict');
      const became = await rewriteText(tx, at, current, { ...next, now });
      const data = { ...decided, state: 'accepted', became } as const;
      await tx.textCorrection.updateMany({ where: { id }, data });
    } else {
      const data = { ...decided, state: 'declined', reason: decision.reason } as const;
      await tx.textCorrection.updateMany({ where: { id }, data });
    }
    const isAccepted = decision.decision === 'accept';
    const about = { itemId: item.id };
    const news: News[] = [];
    if (correction.memberId !== who.member.id) {
      const kind = isAccepted ? 'text_correction_accepted' : 'text_correction_declined';
      news.push({ memberId: correction.memberId, kind, about });
    }
    // Whoever brought the item hears of it, unless the correction was their own or they decided about it.
    if (isAccepted && ![correction.memberId, who.member.id].includes(item.memberId)) {
      news.push({ memberId: item.memberId, kind: 'text_corrected', about });
    }
    await tell(tx, news, now);
    const action = isAccepted ? 'text_accepted' : 'text_declined';
    await writeDown(database, who.member, { action, item: item.id });
  });

const ABOUT = {
  fileId: true,
  text: { select: { file: { select: { item: { select: ITEM } } } } },
} as const;
