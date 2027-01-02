import {
  Refusal,
  REPORTS_AT_ONCE,
  type ListedReports,
  type OpenedReport,
  type ReportAnswer,
  type ReportsWish,
} from '@rodnapamet/contracts';
import { emit, lockItem, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import {
  may,
  MOST_SETTLEMENTS,
  ofAnswer,
  outcomesFor,
  requestNumber,
  waitOf,
  type Figure,
  type ReportOutcome,
} from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { firstOf } from '../corrections/page.ts';
import { countFigure } from '../figures.ts';
import { holdContributor, mayReview } from '../reviews/item.ts';
import type { StaffTools } from '../staff.ts';
import { ANSWERS, answersTo } from './answers.ts';

const ITEM = { select: { id: true, kind: true, title: true, state: true } } as const;

const LISTED = {
  ...{ id: true, kind: true, createdAt: true, waitingSince: true, item: ITEM },
  ...{ outcome: true, finalOutcome: true, objectedAt: true },
} as const;

/**
 * What waits for our answer, the longest first, or what we have answered, the latest first. It leaves out what whoever
 * asks may not judge: what they have brought themselves, and what belongs to a settlement that they look after. Who has
 * sent a report and what they wrote is not in it: for that our team opens it.
 */
export const listReports = (
  staff: SignedIn,
  { answered, after }: ReportsWish,
  { database, clock }: StaffTools,
): Promise<ListedReports> =>
  database.withSystem('List the reports about items in the archive', async (tx) => {
    const standing = await standingNow(tx, staff, clock.now());
    if (!may(standing, 'review_item', null)) throw new Refusal('forbidden');
    const found = await tx.report.findMany({
      where: {
        waitingSince: answered ? null : { not: null },
        memberId: { not: staff.member.id },
        item: { settlements: { none: { settlement: { in: [...(standing?.stewardOf ?? [])] } } } },
      },
      // An objection does not bring a report to the top again once it is settled.
      orderBy: [answered ? { answeredAt: 'desc' } : { waitingSince: 'asc' }, { id: 'asc' }],
      select: LISTED,
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: REPORTS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, REPORTS_AT_ONCE);
    return { reports: shown.map(listed), next };
  });

/**
 * Shows our team a report as it was written. Whoever reports has sent it to us to read, so the report itself is the
 * reason, and that it was opened stands in the record.
 */
export const readReport = (
  staff: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<OpenedReport> =>
  database.withSystem('Show our team a report about an item', async (tx) => {
    const report = await findForJudging(tx, staff, id, clock.now());
    // Before the answer leaves us: what cannot be written down is not shown.
    await writeDown(database, staff.member, { action: 'report_opened', item: report.item.id });
    const { explanation, name, email, language, hidAt } = report;
    return {
      ...listed(report),
      ...{ explanation, name, email, language, hidAt: hidAt?.toISOString() ?? null },
      ...answersTo(report),
      needsAnother: needsAnother(report, staff),
      outcomes: report.waitingSince ? [...outcomesFor(isShown(report))] : [],
    };
  });

/**
 * Answers a report. What we say has to be true of the item at this moment, so whoever answers first does what has to be
 * done with the item itself. If somebody has objected to our first answer, this is the last one, and somebody else of
 * us has to give it.
 */
export const answerReport = (
  staff: SignedIn,
  { id, outcome, answer }: ReportAnswer & { readonly id: string },
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Answer a report about an item', async (tx) => {
    const now = clock.now();
    const about = await tx.report.findUnique({ where: { id }, select: { itemId: true } });
    if (about) {
      // Nobody hides it or shows it again between our look at it and our answer.
      await holdContributor(tx, about.itemId);
      await lockItem(tx, about.itemId);
    }
    const report = await findForJudging(tx, staff, id, now);
    if (needsAnother(report, staff)) throw new Refusal('forbidden');
    if (!outcomesFor(isShown(report)).includes(outcome)) throw new Refusal('conflict');
    const by = staff.member.id;
    const answered = await tx.report.updateMany({
      // Somebody else may have answered in the meantime.
      where: { id, waitingSince: { not: null } },
      data: report.objectedAt
        ? { reconsideredAt: now, reconsideredBy: by, finalOutcome: outcome, finalAnswer: answer }
        : { answeredAt: now, answeredBy: by, outcome, answer },
    });
    if (answered.count === 0) throw new Refusal('conflict');
    await countFigure(tx, now, ...figuresOf(report, outcome, now));
    await emit(tx, { name: 'report.answered', about: id });
    await writeDown(database, staff.member, { action: 'report_answered', item: report.item.id });
  });

/** An objection counts as upheld when our last answer is another one than the first. */
function figuresOf(
  { createdAt, objectedAt, outcome: first }: Pick<Row, 'createdAt' | 'objectedAt' | 'outcome'>,
  outcome: ReportOutcome,
  now: Date,
): readonly Figure[] {
  if (!objectedAt) return [ofAnswer(outcome), waitOf(createdAt, now)];
  return outcome === first ? [] : ['objection.upheld'];
}

const readRow = (tx: SystemTransaction, id: string) =>
  tx.report.findUnique({
    where: { id },
    select: {
      ...{ ...LISTED, ...ANSWERS },
      ...{ memberId: true, answeredBy: true, explanation: true, hidAt: true },
      ...{ name: true, email: true, language: true },
      item: {
        select: {
          ...ITEM.select,
          settlements: { select: { settlement: true }, take: MOST_SETTLEMENTS },
        },
      },
    },
  });

type Row = NonNullable<Awaited<ReturnType<typeof readRow>>>;

interface Listed extends Pick<Row, Exclude<keyof typeof LISTED, 'item'>> {
  readonly item: Omit<Row['item'], 'settlements'>;
}

/** A report, for somebody who may judge its item. Whoever may not does not learn whether it is there. */
async function findForJudging(
  tx: SystemTransaction,
  staff: SignedIn,
  id: string,
  now: Date,
): Promise<Row> {
  const standing = await standingNow(tx, staff, now);
  const report = await readRow(tx, id);
  const settlements = report?.item.settlements.map(({ settlement }) => settlement) ?? [];
  const item = report && { memberId: report.memberId, settlements };
  if (!mayReview(standing, staff.member.id, item ?? undefined)) throw new Refusal('forbidden');
  if (!report) throw new Refusal('not_found');
  return report;
}

const isShown = ({ item }: Pick<Listed, 'item'>): boolean => item.state === 'published';

/** Nobody settles an objection to their own answer. */
const needsAnother = (report: Row, { member }: SignedIn): boolean =>
  report.waitingSince !== null && report.answeredBy === member.id;

function listed(report: Listed): ListedReports['reports'][number] {
  const { id, kind, createdAt, waitingSince, outcome, finalOutcome, objectedAt, item } = report;
  return {
    ...{ id, number: requestNumber(id), kind, sentAt: createdAt.toISOString() },
    waitsSince: waitingSince?.toISOString() ?? null,
    isObjectedTo: objectedAt !== null,
    outcome: finalOutcome ?? outcome,
    item: { id: item.id, kind: item.kind, title: item.title, isShown: isShown(report) },
  };
}
