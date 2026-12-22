import { Refusal, type SecondStep } from '@rodnapamet/contracts';
import { holdMember, type SystemTransaction } from '@rodnapamet/db';
import { RECOVERY_CODES, recoveryCodeIn } from '@rodnapamet/domain';
import { openSecret, sealSecret, stepOf, type AppKeys } from './app-code.ts';
import { whichIs } from './hash.ts';
import type { AccountTools } from './links.ts';
import { notify } from './notices.ts';
import { MOST_TRIES, oneTry } from './phone-code.ts';
import { beginSession, type Device, type NewSession } from './session.ts';

const DAY = 86_400_000;
/**
 * How many wrong codes from an app we take in a day. With more, somebody who has the password would hit
 * the right one some time: there are only a million. A recovery code works all the same.
 */
const MOST_MISSES = 10;

export interface SecondStepTools extends AccountTools {
  /** Encrypt the secrets of the apps. */
  readonly secondStepKeys: AppKeys;
}

export interface Finished {
  readonly session: NewSession;
  /** The address and the telephone of the member, for a browser that wants to be known by them. */
  readonly contacts: readonly string[];
}

/** Begins the session for which the first thing was shown before, now that there is a second. */
export async function finishSignIn(
  { id, code }: SecondStep,
  device: Device,
  tools: SecondStepTools,
): Promise<Finished> {
  const { database, clock } = tools;
  const now = clock.now();
  const half = await database.withSystem('Count a try of a second step', (tx) =>
    countTry(tx, id, now),
  );
  if (!half) throw new Refusal('not_found');
  const { memberId, tries, createdAt } = half;
  const paper = recoveryCodeIn(code);
  if (paper === undefined && half.misses > MOST_MISSES) throw new Refusal('rate_limited');

  const use =
    paper === undefined
      ? useAppCode(half, code, now, tools.secondStepKeys)
      : await useRecoveryCode(half, paper);
  if (!use) {
    if (tries === MOST_TRIES) {
      await database.withSystem('Tell of wrong codes', (tx) => tellOfMisses(tx, memberId, now));
    }
    throw wrongCode();
  }
  return database.withSystem('Sign in with the second step', async (tx) => {
    const member = await holdMember(tx, { id: memberId });
    // It is gone if somebody else was quicker.
    const { count } = await tx.halfSession.deleteMany({ where: { id } });
    // A new password ends everything that has begun before. The row stays till then, with its tries.
    const isOld = { memberId, changedAt: { gt: createdAt } };
    const outdated = await tx.password.count({ where: isOld });
    if (!member || count === 0 || outdated > 0) throw new Refusal('not_found');
    // Every code works once, also when it is used twice in the same moment.
    if ((await use(tx)).count === 0) throw wrongCode();
    const session = await beginSession(tx, memberId, device, now, { bothSteps: true });
    if (paper !== undefined) await notify(tx, memberId, 'code_used', now);
    const contacts = [member.email, member.phone].filter((contact) => contact !== null);
    return { session, contacts };
  });
}

const wrongCode = () => new Refusal('bad_request', { fields: ['body.code'] });

type Half = NonNullable<Awaited<ReturnType<typeof countTry>>>;
/** Uses a right code up, and says whether it was still there. */
type Use = (tx: SystemTransaction) => Promise<{ readonly count: number }>;

async function countTry(tx: SystemTransaction, id: string, now: Date) {
  const { where, data } = oneTry(id, now);
  const found = await tx.halfSession.findUnique({
    where,
    select: { memberId: true, createdAt: true },
  });
  if (!found) return undefined;
  const { memberId, createdAt } = found;
  // So that tries at the same moment see each other.
  await holdMember(tx, { id: memberId });
  const app = await tx.authenticator.findFirst({
    where: { memberId, confirmedAt: { not: null } },
    select: { secret: true, recoveryCodes: { select: { hash: true }, take: RECOVERY_CODES } },
  });
  const { count } = await tx.halfSession.updateMany({ where, data });
  if (!app || count === 0) return undefined;
  const { tries } = await tx.halfSession.findUniqueOrThrow({ where: { id } });
  const { _sum: sum } = await tx.halfSession.aggregate({
    where: { memberId, createdAt: { gt: new Date(now.getTime() - DAY) } },
    _sum: { tries: true },
  });
  const hashes = app.recoveryCodes.map(({ hash }) => hash);
  return { memberId, createdAt, tries, misses: Number(sum.tries), secret: app.secret, hashes };
}

function useAppCode(
  { memberId, secret: sealed }: Half,
  code: string,
  now: Date,
  keys: AppKeys,
): Use | undefined {
  const secret = openSecret(sealed, memberId, keys);
  const step = stepOf(secret, code, now);
  if (step === undefined) return undefined;
  return (tx) =>
    tx.authenticator.updateMany({
      where: { memberId, lastStep: { lt: step } },
      // Encrypts it again, so that an old key can go when everybody has been here once.
      data: { lastStep: step, secret: sealSecret(secret, memberId, keys) },
    });
}

async function useRecoveryCode({ memberId, hashes }: Half, code: string): Promise<Use | undefined> {
  const hash = await whichIs(code, hashes);
  if (hash === undefined) return undefined;
  return (tx) => tx.recoveryCode.deleteMany({ where: { memberId, hash } });
}

/** Whoever comes this far has the password, so the member needs a new one. Once in a day is enough. */
async function tellOfMisses(tx: SystemTransaction, memberId: string, now: Date): Promise<void> {
  const kind = 'codes_missed';
  const since = new Date(now.getTime() - DAY);
  await holdMember(tx, { id: memberId });
  const told = await tx.accountNotice.count({
    where: { memberId, kind, createdAt: { gt: since } },
  });
  if (told === 0) await notify(tx, memberId, kind, now);
}
