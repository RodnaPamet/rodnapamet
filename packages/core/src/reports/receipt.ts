import { Refusal, type Receipt } from '@rodnapamet/contracts';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, lastDayToObject, requestNumber } from '@rodnapamet/domain';
import { idInLink, isReportToken } from '../accounts/tokens.ts';
import { countFigure } from '../figures.ts';
import { ANSWERS, answersTo } from './answers.ts';
import type { ReportTools } from './send.ts';

/** What has become of a report, for whoever has the link from its receipt. */
export const openReceipt = (
  token: string,
  { database, linkSecret }: Omit<ReportTools, 'clock'>,
): Promise<Receipt> =>
  database.withSystem('Show somebody what has become of their report', async (tx) =>
    receiptOf(await findByLink(tx, token, linkSecret)),
  );

/**
 * Whoever reported does not agree with our answer and says why. They can do it once, within six months, and somebody
 * else of us looks at it.
 */
export const objectToAnswer = (
  { token, objection }: { readonly token: string; readonly objection: string },
  { database, clock, linkSecret }: ReportTools,
): Promise<Receipt> =>
  database.withSystem('Keep an objection to our answer to a report', async (tx) => {
    const now = clock.now();
    const report = await findByLink(tx, token, linkSecret);
    // Sent twice, because the first answer got lost on its way, it is still one objection.
    if (report.objection === objection) return receiptOf(report);
    const until = lastDayToObject(report);
    if (!until || until < dayInBulgaria(now)) throw new Refusal('conflict');
    const { count } = await tx.report.updateMany({
      where: { id: report.id, objectedAt: null },
      data: { objection, objectedAt: now },
    });
    if (count === 0) throw new Refusal('conflict');
    await countFigure(tx, now, 'objection');
    await emit(tx, { name: 'report.objected', about: report.id });
    return receiptOf({ ...report, objection, objectedAt: now });
  });

const readRow = (tx: SystemTransaction, id: string) =>
  tx.report.findUnique({
    where: { id },
    select: {
      ...{ id: true, createdAt: true, kind: true, ...ANSWERS },
      item: { select: { state: true } },
    },
  });

type Row = NonNullable<Awaited<ReturnType<typeof readRow>>>;

/** The link is the only key, so a wrong one says nothing about what is there. */
async function findByLink(tx: SystemTransaction, token: string, linkSecret: string): Promise<Row> {
  const report = await readRow(tx, idInLink(token));
  if (!report || !isReportToken(linkSecret, report, token)) throw new Refusal('not_found');
  return report;
}

const receiptOf = (report: Row): Receipt => ({
  ...{ number: requestNumber(report.id), sentAt: report.createdAt.toISOString() },
  ...{ kind: report.kind, isHidden: report.item.state !== 'published' },
  ...answersTo(report),
  canObjectUntil: lastDayToObject(report),
});
