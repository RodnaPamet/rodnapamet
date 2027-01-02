import { Refusal, type Report, type SentReport } from '@rodnapamet/contracts';
import { emit, lockItem, type Database, type SystemTransaction } from '@rodnapamet/db';
import { hidesAtOnce, ofReport, requestNumber } from '@rodnapamet/domain';
import { notify } from '../accounts/notices.ts';
import { reportToken } from '../accounts/tokens.ts';
import { moveItem } from '../archive/move.ts';
import type { Clock } from '../clock.ts';
import { countFigure } from '../figures.ts';
import { holdContributor } from '../reviews/item.ts';

export interface ReportTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
  readonly linkSecret: string;
}

/**
 * Keeps what somebody says about an item that everybody can see. Who says that a person in it is alive is believed
 * until one of us has looked: the item cannot be seen from this moment.
 */
export const sendReport = (
  report: Report,
  { database, clock, linkSecret }: ReportTools,
): Promise<SentReport> =>
  database.withSystem('Keep what somebody says about an item', async (tx) => {
    await holdContributor(tx, report.item);
    await lockItem(tx, report.item);
    const sent = (await sentBefore(tx, report)) ?? (await keep(tx, report, clock.now()));
    return {
      number: requestNumber(report.id),
      receipt: reportToken(linkSecret, { id: report.id, createdAt: sent.createdAt }),
      isHidden: sent.isHidden,
    };
  });

type Told = Omit<Report, 'isTrue'>;

interface Sent {
  readonly createdAt: Date;
  readonly isHidden: boolean;
}

/** The answer may have got lost. Then the same report comes again, perhaps after it has hidden the item. */
async function sentBefore(tx: SystemTransaction, told: Told): Promise<Sent | undefined> {
  const earlier = await tx.report.findUnique({
    where: { id: told.id },
    select: {
      ...{ createdAt: true, itemId: true, kind: true, explanation: true },
      item: { select: { state: true } },
    },
  });
  if (!earlier) return undefined;
  const isSame =
    earlier.itemId === told.item &&
    earlier.kind === told.kind &&
    earlier.explanation === told.explanation;
  if (!isSame) throw new Refusal('conflict');
  return { createdAt: earlier.createdAt, isHidden: earlier.item.state !== 'published' };
}

async function keep(tx: SystemTransaction, { item: id, ...told }: Told, now: Date): Promise<Sent> {
  const item = await tx.archiveItem.findUnique({
    where: { id, state: 'published' },
    select: { memberId: true },
  });
  // Also when there is such an item and only we can see it: nobody finds out here what is hidden.
  if (!item) throw new Refusal('not_found');
  const isHidden = hidesAtOnce(told.kind);
  await tx.report.createMany({
    data: {
      ...{ id: told.id, itemId: id, memberId: item.memberId, createdAt: now },
      ...{ kind: told.kind, explanation: told.explanation, language: told.language },
      ...{ name: told.name ?? null, email: told.email ?? null, hidAt: isHidden ? now : null },
    },
  });
  if (isHidden) await hide(tx, { id, memberId: item.memberId }, now);
  await countFigure(tx, now, ofReport(told.kind));
  await emit(tx, { name: 'report.sent', about: told.id });
  return { createdAt: now, isHidden };
}

async function hide(
  tx: SystemTransaction,
  { id, memberId }: { readonly id: string; readonly memberId: string },
  now: Date,
): Promise<void> {
  await tx.archiveItem.updateMany({ where: { id }, data: { watched: true } });
  await moveItem(tx, 'server', { id, to: 'hidden', now });
  // A death that somebody disputes has to be confirmed again.
  await tx.personMention.updateMany({
    where: { itemId: id, confirmedBy: { not: null } },
    data: { confirmedBy: null },
  });
  await notify(tx, memberId, 'item_reported', now);
}
