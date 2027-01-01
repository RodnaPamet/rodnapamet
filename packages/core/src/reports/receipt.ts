import { Refusal, type Receipt } from '@rodnapamet/contracts';
import { requestNumber } from '@rodnapamet/domain';
import { idInLink, isReportToken } from '../accounts/tokens.ts';
import type { ReportTools } from './send.ts';

/** What has become of a report, for whoever has the link from its receipt. */
export const openReceipt = (
  token: string,
  { database, linkSecret }: Omit<ReportTools, 'clock'>,
): Promise<Receipt> =>
  database.withSystem('Show somebody what has become of their report', async (tx) => {
    const report = await tx.report.findUnique({
      where: { id: idInLink(token) },
      select: {
        ...{ id: true, createdAt: true, kind: true },
        item: { select: { state: true } },
      },
    });
    if (!report || !isReportToken(linkSecret, report, token)) throw new Refusal('not_found');
    return {
      number: requestNumber(report.id),
      sentAt: report.createdAt.toISOString(),
      kind: report.kind,
      isHidden: report.item.state !== 'published',
    };
  });
