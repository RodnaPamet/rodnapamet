import type { MissingPlace } from '@rodnapamet/domain';

/** What has to be read of a missing place to say which one it is. */
export const TOLD = { id: true, name: true, kind: true, status: true, sentAt: true } as const;

/** The database keeps the statuses of all settlements in one type, and refuses this one here. */
export function statusOf(status: MissingPlace['status'] | 'merged'): MissingPlace['status'] {
  if (status === 'merged') throw new Error('A missing place cannot be a part of another one.');
  return status;
}
