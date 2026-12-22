import type { Database } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';

/** Something that a member has done and that stays written down. It holds ids and never names. */
export interface Act {
  readonly action: 'copy' | 'death_reported' | 'copy_for_heirs';
  /** The member to whom it was done, if somebody of our team did it. */
  readonly to?: string;
  /** What gave them the reason. */
  readonly reason?: string;
  readonly at: Date;
}

export const writeDown = (
  database: Pick<Database, 'withViewer'>,
  member: Member,
  { action, to, reason, at }: Act,
): Promise<unknown> =>
  database.withViewer(member, (tx) =>
    // Not "create", which would read back what members may only add to.
    tx.auditEntry.createMany({
      data: {
        memberId: member.id,
        action,
        createdAt: at,
        ...(to !== undefined && { subjectType: 'member', subjectId: to }),
        ...(reason !== undefined && { reason }),
      },
    }),
  );
