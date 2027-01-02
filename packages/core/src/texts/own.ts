import {
  CORRECTIONS_AT_ONCE,
  type OwnTextCorrections,
  type TextCorrectionsWish,
} from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';
import { firstOf } from '../corrections/page.ts';
import { changesInAnswer, ITEM, placeIn } from './page.ts';

/**
 * All that this member has corrected in texts, the newest first. Of an item that nobody can see at the moment it says
 * neither the title nor the lines: whoever took it away did not want them to be read.
 */
export const listOwnTextCorrections = (
  { id: memberId }: Member,
  { after }: TextCorrectionsWish,
  { database }: { readonly database: Database },
): Promise<OwnTextCorrections> =>
  database.withSystem('Show a member the corrections of texts that they have sent', async (tx) => {
    const found = await tx.textCorrection.findMany({
      where: { memberId },
      include: { text: { select: { file: { select: { item: { select: ITEM } } } } } },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: CORRECTIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, CORRECTIONS_AT_ONCE);
    const corrections: OwnTextCorrections['corrections'] = [];
    for (const { id, fileId: file, page, text, changes, ...correction } of shown) {
      const { item } = text.file;
      const isSeen = item.state === 'published';
      corrections.push({
        ...{ id, state: correction.state, reason: correction.reason, isWhole: correction.isWhole },
        about: isSeen
          ? {
              item: { id: item.id, title: item.title ?? '' },
              ...(await placeIn(tx, item.id, { file, page })),
              changes: changesInAnswer(changes),
            }
          : null,
        sentAt: correction.sentAt.toISOString(),
        decidedAt: correction.decidedAt?.toISOString() ?? null,
      });
    }
    return { corrections, next };
  });
