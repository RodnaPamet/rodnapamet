import { Refusal } from '@rodnapamet/contracts';
import { emit, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { answerBy, dayInBulgaria, may } from '@rodnapamet/domain';
import type { StaffTools } from '../staff.ts';

/** What the team has decided. The words are those of the letter. */
export interface RequestAnswer {
  readonly outcome: 'done' | 'refused';
  readonly text: string;
}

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
  });

/** Answers a request for good. Whoever asked gets the words by letter. */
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
    const { count } = await tx.dataRequest.updateMany({
      where: { id, closedAt: null },
      data: { closedAt: now, closedBy: staff.member.id, outcome, answer },
    });
    if (count === 0) throw new Refusal('conflict');
    await emit(tx, { name: 'data_request.closed', about: id });
  });

async function mustAnswer(tx: SystemTransaction, staff: SignedIn, now: Date): Promise<void> {
  if (!may(await standingNow(tx, staff, now), 'answer_request')) throw new Refusal('forbidden');
}

/** One that nobody has confirmed may come from anybody, so for the team it is not there yet. */
async function openRequest(tx: SystemTransaction, id: string) {
  const asked = await tx.dataRequest.findUnique({ where: { id, confirmedAt: { not: null } } });
  if (!asked) throw new Refusal('not_found');
  return asked;
}
