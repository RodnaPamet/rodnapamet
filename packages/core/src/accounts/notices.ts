import { randomUUID } from 'node:crypto';
import { emit, type SystemTransaction } from '@rodnapamet/db';

/** Of what members hear, and how the letter and the text message about it are called in messages/. */
export const NOTICES = {
  app_added: 'appAdded',
  app_removed: 'appRemoved',
  codes_renewed: 'codesRenewed',
  code_used: 'codeUsed',
  codes_missed: 'codesMissed',
  passkey_added: 'passkeyAdded',
  passkey_removed: 'passkeyRemoved',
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
  await emit(tx, { name: 'account_notice.added', about: id });
}
