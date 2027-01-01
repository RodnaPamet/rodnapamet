import type { ViewerTransaction } from '@rodnapamet/db';
import type { ItemOutcome, ReturnReason } from '@rodnapamet/domain';

/** What one of us has decided about an item. Who it was the contributor does not learn. */
export interface Decision {
  readonly decidedAt: Date;
  readonly outcome: ItemOutcome;
  readonly reasons: readonly ReturnReason[];
  readonly words: string | null;
}

/** The latest decisions about an item, the last one first. */
export const decisionsOf = (
  tx: Pick<ViewerTransaction, 'itemDecision'>,
  itemId: string,
  most: number,
): Promise<Decision[]> =>
  tx.itemDecision.findMany({
    where: { itemId },
    orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
    select: { decidedAt: true, outcome: true, reasons: true, words: true },
    take: most,
  });
