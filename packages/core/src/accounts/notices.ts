import { randomUUID } from 'node:crypto';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { note } from '../audit.ts';
import { dayIn, type Language } from './day.ts';

/** Of what members hear, and how the letter and the text message about it are called in messages/. */
export const NOTICES = {
  app_added: 'appAdded',
  app_removed: 'appRemoved',
  codes_renewed: 'codesRenewed',
  code_used: 'codeUsed',
  codes_missed: 'codesMissed',
  passkey_added: 'passkeyAdded',
  passkey_removed: 'passkeyRemoved',
  leaving: 'leaving',
  staying: 'staying',
  death_reported: 'deathReported',
} as const;

/** What is heard of a recovery, by the member and by whoever asks for the account. */
export const RECOVERY_NEWS = {
  claimed: 'recoveryClaimed',
  granted: 'recoveryGranted',
  moved: 'recoveryMoved',
  waits: 'recoveryWaits',
  ready: 'recoveryReady',
} as const;

/** Keeps that a member has to hear of something. The worker writes the letter or the text message. */
export async function notify(
  tx: SystemTransaction,
  memberId: string,
  kind: keyof typeof NOTICES,
  now: Date,
): Promise<void> {
  const id = randomUUID();
  await tx.accountNotice.create({ data: { id, memberId, kind, createdAt: now } });
  // Of a report it stands written down who of our team made it.
  if (kind !== 'death_reported') await note(tx, kind, memberId);
  await emit(tx, { name: 'account_notice.added', about: id });
}

interface Notice {
  readonly kind: keyof typeof NOTICES;
  readonly memberId: string;
  readonly member: { readonly language: Language };
}

/** What stands in what a member hears, as it is now. Nothing if it is no longer true. */
export async function wordsOf(tx: SystemTransaction, { kind, memberId, member }: Notice) {
  const left = String(await tx.recoveryCode.count({ where: { memberId } }));
  if (kind !== 'leaving' && kind !== 'death_reported') return { left };
  const departure = await tx.departure.findUnique({ where: { memberId } });
  const isReported = departure?.requestId != null;
  if (!departure || isReported !== (kind === 'death_reported')) return undefined;
  return { left, day: dayIn(member.language, departure.dueAt) };
}
