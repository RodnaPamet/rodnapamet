import {
  REQUEST_LIMITS,
  type ListedRequests,
  type OpenedRequest,
  type RequestsWish,
} from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, isSameName, requestNumber, type Day } from '@rodnapamet/domain';
import { isOver } from '../accounts/departure.ts';
import { writeDown } from '../audit.ts';
import type { StaffTools } from '../staff.ts';
import { mustAnswer, openRequest } from './answer.ts';

type Asked = Awaited<ReturnType<typeof openRequest>>;

/**
 * What waits for an answer, the most urgent first, or what we have answered, the latest first. Who asks
 * and about whom is not in it: for that our team opens a request.
 */
export const listRequests = (
  staff: SignedIn,
  { answered, after }: RequestsWish,
  { database, clock }: StaffTools,
): Promise<ListedRequests> =>
  database.withSystem('List the requests about personal data', async (tx) => {
    await mustAnswer(tx, staff, clock.now());
    const found = await tx.dataRequest.findMany({
      where: { confirmedAt: { not: null }, closedAt: answered ? { not: null } : null },
      orderBy: [answered ? { closedAt: 'desc' } : { answerBy: 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: REQUEST_LIMITS.atOnce + 1,
    });
    const shown = found.slice(0, REQUEST_LIMITS.atOnce);
    return {
      requests: shown.map(listed),
      next: found.length > shown.length ? (shown.at(-1)?.id ?? null) : null,
    };
  });

/**
 * Shows our team a request as it was written, and how far we are with it. Whoever asks has sent it to us
 * to read, so the request itself is the reason, and it stands in the record with whoever opened it.
 */
export const readRequest = (
  staff: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<OpenedRequest> =>
  database.withSystem('Show our team a request about personal data', async (tx) => {
    const now = clock.now();
    await mustAnswer(tx, staff, now);
    const asked = await openRequest(tx, id);
    const deceased = await deceasedOf(tx, asked, now);
    const others = await othersAbout(tx, asked, deceased);
    // Before the answer leaves us: what cannot be written down is not shown.
    await writeDown(database, staff.member, { action: 'request_opened', request: id });
    const { name, email, personName, details, extendedBecause, answer } = asked;
    return {
      ...listed(asked),
      name,
      email,
      personName,
      details,
      canExtend: !asked.closedAt && !asked.extendedAt && lastDay(asked) >= dayInBulgaria(now),
      extendedBecause,
      answer,
      deceased,
      others,
    };
  });

const listed = (asked: Asked) => ({
  id: asked.id,
  number: requestNumber(asked.id),
  askedAt: asked.createdAt.toISOString(),
  language: asked.language,
  subject: asked.subject,
  wish: asked.wish,
  answerBy: lastDay(asked),
  isExtended: asked.extendedAt !== null,
  closedAt: asked.closedAt?.toISOString() ?? null,
  outcome: asked.outcome,
});

/** The database gives the day to every request that is confirmed. */
const lastDay = ({ answerBy, createdAt }: Asked): Day =>
  (answerBy ?? createdAt).toISOString().slice(0, 10);

/** Whose death was reported with this request, and whether the family has its copy. */
async function deceasedOf(tx: SystemTransaction, { id, wish, closedAt }: Asked, now: Date) {
  const done = async (action: 'death_reported' | 'copy_for_heirs') =>
    tx.auditEntry.findMany({
      where: { requestId: id, action },
      orderBy: { createdAt: 'desc' },
      take: REQUEST_LIMITS.accounts,
    });
  const members = [
    ...new Set((await done('death_reported')).flatMap((act) => act.subjectId ?? [])),
  ];
  if (members.length === 0) return [];
  const copies = await done('copy_for_heirs');
  const reported = { memberId: { in: members }, requestId: { not: null } };
  const take = REQUEST_LIMITS.accounts;
  const leaving = await tx.departure.findMany({ where: reported, take });
  const over = await tx.departure.findMany({ where: { ...reported, ...isOver(now) }, take });
  return members.map((member) => ({
    member,
    leavesAt: leaving.find(({ memberId }) => memberId === member)?.dueAt.toISOString() ?? null,
    canCopy: wish === 'copy' && !closedAt && over.some(({ memberId }) => memberId === member),
    copiedAt: copies.find(({ subjectId }) => subjectId === member)?.createdAt.toISOString() ?? null,
  }));
}

/**
 * Who else waits for an answer about somebody who has died. Answering one deletes the account, and with
 * it what the others have asked for.
 */
async function othersAbout(
  tx: SystemTransaction,
  { id, subject, personName }: Asked,
  deceased: OpenedRequest['deceased'],
) {
  if (subject !== 'deceased') return [];
  const reports = await tx.auditEntry.findMany({
    where: {
      action: 'death_reported',
      subjectType: 'member',
      subjectId: { in: deceased.map(({ member }) => member) },
    },
    take: REQUEST_LIMITS.others,
  });
  const sameAccount = new Set(reports.map(({ requestId }) => requestId));
  const waiting = await tx.dataRequest.findMany({
    where: { id: { not: id }, subject, confirmedAt: { not: null }, closedAt: null },
    orderBy: { answerBy: 'asc' },
    take: REQUEST_LIMITS.others,
  });
  return waiting
    .filter(
      (other) => sameAccount.has(other.id) || isSameName(other.personName ?? '', personName ?? ''),
    )
    .map((other) => ({ id: other.id, number: requestNumber(other.id) }));
}
