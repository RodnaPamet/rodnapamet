import { Refusal, type ConfirmedRequest, type DataRequest } from '@rodnapamet/contracts';
import { emit, type Database } from '@rodnapamet/db';
import {
  answerBy,
  dayInBulgaria,
  REQUEST_LINK_DAYS,
  requestNumber,
  type Viewer,
} from '@rodnapamet/domain';
import { idInLink, isRequestToken } from '../accounts/tokens.ts';
import type { Clock } from '../clock.ts';

export interface RequestTools {
  readonly database: Pick<Database, 'withViewer' | 'withSystem'>;
  readonly clock: Clock;
  readonly linkSecret: string;
}

/** Keeps what somebody asks about personal data. Their address gets a letter with a link. */
export const receiveRequest = (
  viewer: Viewer,
  asked: DataRequest,
  { database, clock }: Omit<RequestTools, 'linkSecret'>,
): Promise<void> =>
  database.withViewer(viewer, async (tx) => {
    const { count } = await tx.dataRequest.createMany({
      data: { ...asked, personName: asked.personName ?? null, createdAt: clock.now() },
      skipDuplicates: true,
    });
    if (count > 0) await emit(tx, { name: 'data_request.sent', about: asked.id });
  });

/**
 * Whoever asks has opened the link in our letter, so the address is theirs and the team gets the request.
 * The month for the answer began when they asked. A second click gives the same answer as the first.
 */
export async function confirmRequest(
  token: string,
  { database, clock, linkSecret }: RequestTools,
): Promise<ConfirmedRequest> {
  const id = idInLink(token);
  return database.withSystem('Confirm a request about personal data', async (tx) => {
    const now = clock.now();
    const asked = await tx.dataRequest.findUnique({ where: { id, closedAt: null } });
    if (!asked || !isRequestToken(linkSecret, asked, token)) throw new Refusal('not_found');
    if (asked.answerBy) return { number: requestNumber(id), answerBy: asDay(asked.answerBy) };

    const isOld = now.getTime() - asked.createdAt.getTime() > REQUEST_LINK_DAYS * 86_400_000;
    if (isOld) throw new Refusal('not_found');
    const lastDay = answerBy(dayInBulgaria(asked.createdAt));
    const { count } = await tx.dataRequest.updateMany({
      where: { id, confirmedAt: null },
      data: { confirmedAt: now, answerBy: new Date(lastDay) },
    });
    if (count > 0) await emit(tx, { name: 'data_request.confirmed', about: id });
    return { number: requestNumber(id), answerBy: lastDay };
  });
}

const asDay = (date: Date) => date.toISOString().slice(0, 10);
