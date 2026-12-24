import { RECOVERY_DAYS, RECOVERY_OPEN_DAYS } from './session.ts';

const DAY = 86_400_000;

/** How somebody of our team made sure that a lost account belongs to whoever asks for it. */
export const RECOVERY_CHECKS = ['old_contact', 'knows_account', 'seen'] as const;
export type RecoveryCheck = (typeof RECOVERY_CHECKS)[number];

/**
 * How far a recovery has come. "asked": a second one of our team has to agree. "refused": the member has
 * said no since then, or before. "waiting": the member can still say no. "ready": it can be ended now.
 * "lapsed": nobody ended it in time, so it can only be dropped.
 */
export const RECOVERY_STATES = [
  'asked',
  'refused',
  'waiting',
  'ready',
  'lapsed',
  'finished',
  'dropped',
] as const;
export type RecoveryState = (typeof RECOVERY_STATES)[number];

/** Tells how far a recovery has come, and when that changes by itself, if it does. */
export function recoveryState(
  recovery: {
    readonly approvedAt: Date | null;
    readonly objectedAt: Date | null;
    readonly finishedAt: Date | null;
    readonly droppedAt: Date | null;
  },
  now: Date,
): { readonly state: RecoveryState; readonly until: Date | null } {
  const { approvedAt, objectedAt } = recovery;
  if (recovery.finishedAt) return { state: 'finished', until: null };
  if (recovery.droppedAt) return { state: 'dropped', until: null };
  // A "no" from before the last approval counts no more: whoever approved has heard it.
  if (objectedAt && (!approvedAt || objectedAt > approvedAt)) {
    return { state: 'refused', until: null };
  }
  if (!approvedAt) return { state: 'asked', until: null };
  const isReadyAt = new Date(approvedAt.getTime() + RECOVERY_DAYS * DAY);
  if (now < isReadyAt) return { state: 'waiting', until: isReadyAt };
  const lapsesAt = new Date(approvedAt.getTime() + RECOVERY_OPEN_DAYS * DAY);
  return now < lapsesAt ? { state: 'ready', until: lapsesAt } : { state: 'lapsed', until: null };
}
