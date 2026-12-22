import type { Member } from '@rodnapamet/domain';
import type { PrismaClient } from './generated/client.ts';

/** Somebody who has signed in, and the session with which they did. */
export interface SignedIn {
  readonly member: Member;
  readonly session: string;
}

export interface Sessions {
  /** Whose session it is, if it still lasts. Using it makes it last longer. */
  readonly use: (tokenHash: Uint8Array, now: Date) => Promise<SignedIn | undefined>;
}

export const openSessions = (app: PrismaClient): Sessions => ({
  use: async (tokenHash, now) => {
    const [row] = await app.$queryRaw<{ session: string; member: string }[]>`
      SELECT session, member FROM use_session(${tokenHash}, ${now}) LIMIT 1`;
    return row && { member: { kind: 'member', id: row.member }, session: row.session };
  },
});
