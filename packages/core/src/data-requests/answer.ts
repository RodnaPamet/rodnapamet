import { Refusal, type RequestAnswer } from '@rodnapamet/contracts';
import { emit, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { answerBy, dayInBulgaria, may } from '@rodnapamet/domain';
import { keep } from '../accounts/departure.ts';
import { hold } from '../accounts/own-account.ts';
import { writeDown } from '../audit.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';

/** Hardly anybody has two accounts. */
const MOST_ACCOUNTS = 100;

/**
 * Takes two more months for a difficult request. Whoever asks has to hear of it, and why, within the first
 * month (GDPR, art. 12(3)), so it works only once and not after that.
 */
export const extendRequest = (
  staff: SignedIn,
  id: string,
  because: string,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take more time for a request about personal data', async (tx) => {
    const now = clock.now();
    await mustAnswer(tx, staff, now);
    const asked = await openRequest(tx, id);
    const { count } = await tx.dataRequest.updateMany({
      where: {
        id,
        closedAt: null,
        extendedAt: null,
        answerBy: { gte: new Date(dayInBulgaria(now)) },
      },
      data: {
        extendedAt: now,
        extendedBy: staff.member.id,
        extendedBecause: because,
        answerBy: new Date(answerBy(dayInBulgaria(asked.createdAt), 'longest')),
        remindedOn: null,
      },
    });
    if (count === 0) throw new Refusal('conflict');
    await emit(tx, { name: 'data_request.extended', about: id });
    await writeDown(database, staff.member, { action: 'request_extended', request: id });
  });

/**
 * Answers a request for good. Whoever asked gets the words by letter. If we refuse it, a death that it told
 * us of does not count, and the account stays.
 */
export const closeRequest = (
  staff: SignedIn,
  id: string,
  { outcome, text: answer }: RequestAnswer,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Answer a request about personal data', async (tx) => {
    const now = clock.now();
    await mustAnswer(tx, staff, now);
    await openRequest(tx, id);
    if (outcome === 'refused') await believeInLife(tx, id, now);
    const { count } = await tx.dataRequest.updateMany({
      where: { id, closedAt: null },
      data: { closedAt: now, closedBy: staff.member.id, outcome, answer },
    });
    if (count === 0) throw new Refusal('conflict');
    await emit(tx, { name: 'data_request.closed', about: id });
    await writeDown(database, staff.member, { action: 'request_answered', request: id });
  });

async function believeInLife(tx: SystemTransaction, requestId: string, now: Date): Promise<void> {
  const reported = await tx.departure.findMany({ where: { requestId }, take: MOST_ACCOUNTS });
  for (const { memberId } of reported) {
    await hold(tx, memberId);
    await keep(tx, memberId, now, requestId);
  }
}

export async function mustAnswer(tx: SystemTransaction, staff: SignedIn, now: Date): Promise<void> {
  await mustBeAllowed(tx, staff, now, (who) => may(who, 'answer_request'));
}

/** One that nobody has confirmed may come from anybody, so for the team it is not there yet. */
export async function openRequest(tx: SystemTransaction, id: string) {
  const asked = await tx.dataRequest.findUnique({ where: { id, confirmedAt: { not: null } } });
  if (!asked) throw new Refusal('not_found');
  return asked;
}
