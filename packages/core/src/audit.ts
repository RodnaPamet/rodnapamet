import type { Database, SystemTransaction } from '@rodnapamet/db';
import type { Member, OpeningPurpose } from '@rodnapamet/domain';
import type { NOTICES } from './accounts/notices.ts';

/** What people do here that has to be written down. */
export type ActName =
  | 'copy'
  | 'death_reported'
  | 'copy_for_heirs'
  | 'request_opened'
  | 'request_extended'
  | 'request_answered'
  | 'member_sought'
  | 'member_opened'
  | 'consents_opened'
  | 'consent_taken_back'
  | 'age_corrected'
  | 'space_given'
  | 'suspended'
  | 'suspension_lifted'
  | 'recovery_opened'
  | 'recovery_approved'
  | 'recovery_finished'
  | 'recovery_dropped'
  | 'role_given'
  | 'role_taken'
  | 'steward_declined'
  | 'steward_left'
  | 'correction_accepted'
  | 'correction_declined'
  | 'page_restored'
  | 'text_accepted'
  | 'text_declined'
  | 'text_restored'
  | 'place_added'
  | 'place_declined'
  | 'review_begun'
  | 'item_published'
  | 'item_sent_back'
  | 'item_covered'
  | 'item_taken_down'
  | 'item_removed'
  | 'item_sealed'
  | 'death_opened'
  | 'death_confirmed'
  | 'recognition_opened'
  | 'recognition_confirmed'
  | 'recognition_declined'
  | 'report_opened'
  | 'report_answered';

/** What happens to an account that has to be written down, whoever did it. */
export type EventNoted =
  keyof typeof NOTICES | 'password_changed' | 'contact_changed' | 'signed_out';

/** What somebody did that has to be written down. */
export interface Act {
  readonly action: ActName;
  /** The member to whom it was done, if somebody of our team did it. */
  readonly to?: string;
  /** The item in the archive to which they did it. */
  readonly item?: string;
  /** The request about personal data for which they did it. */
  readonly request?: string;
  /**
   * The settlement whose page they changed or left as it was, or whose steward this is about. For a place
   * that they added it is the new one, and for one that they declined its neighbour.
   */
  readonly settlement?: string;
  /** For what they did it, and what they say about it. */
  readonly purpose?: OpeningPurpose;
  readonly reason?: string;
}

/**
 * Writes down what somebody does, as themselves: the system may not say of anybody that they did
 * something. The database adds when, and lets nobody read it back here or change it later. It holds ids
 * and never names, because it stays for years.
 */
export const writeDown = (
  database: Pick<Database, 'withViewer'>,
  member: Member,
  { action, to, item, request, settlement, purpose, reason }: Act,
) =>
  database.withViewer(member, (tx) =>
    // "create" would read the entry back, which members may not do.
    tx.auditEntry.createMany({
      data: {
        memberId: member.id,
        action,
        ...(to !== undefined && { subjectType: 'member', subjectId: to }),
        ...(item !== undefined && { subjectType: 'item', subjectId: item }),
        ...(request !== undefined && { requestId: request }),
        ...(settlement !== undefined && { settlement }),
        ...(purpose !== undefined && { purpose }),
        ...(reason !== undefined && { reason }),
      },
    }),
  );

/** Notes what happened to an account. Nobody knows here who did it: that is why it is noted. */
export async function note(
  tx: SystemTransaction,
  action: EventNoted,
  memberId: string,
): Promise<void> {
  await tx.auditEntry.create({
    data: { action, subjectType: 'member', subjectId: memberId },
    select: { id: true },
  });
}
