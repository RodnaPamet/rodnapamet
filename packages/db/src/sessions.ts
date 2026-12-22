import {
  dayInBulgaria,
  standingOf,
  type Grant,
  type Member,
  type Standing,
} from '@rodnapamet/domain';
import type { SystemTransaction } from './database.ts';
import type { Prisma, PrismaClient } from './generated/client.ts';

/** Somebody who has signed in, and the session with which they did. */
export interface SignedIn {
  readonly member: Member;
  readonly session: string;
}

/** The same, with what they may do. */
export interface Recognised extends SignedIn {
  readonly standing: Standing;
}

export interface Sessions {
  /** Whose session it is, if it still lasts. Using it makes it last longer. */
  readonly use: (tokenHash: Uint8Array, now: Date) => Promise<Recognised | undefined>;
}

/** As the two functions in the database answer. */
interface StandingRow {
  readonly has_profile: boolean;
  readonly grown_up_on: string | null;
  readonly both_steps: boolean;
  readonly suspended: boolean;
  readonly grants: readonly Grant[];
}

export const openSessions = (app: PrismaClient): Sessions => ({
  use: async (tokenHash, now) => {
    const [row] = await app.$queryRaw<(StandingRow & { session: string; member: string })[]>`
      SELECT * FROM use_session(${tokenHash}, ${now}) LIMIT 1`;
    if (!row) return undefined;
    const { member, session } = row;
    return { member: { kind: 'member', id: member }, session, standing: standingIn(row, now) };
  },
});

/** What somebody may do at this moment, for work that gives power away. Nothing if the session is over. */
export async function standingNow(
  tx: SystemTransaction,
  { session }: SignedIn,
  now: Date,
): Promise<Standing | undefined> {
  const [row] = await (tx as Prisma.TransactionClient).$queryRaw<StandingRow[]>`
    SELECT * FROM standing_of(${session}::uuid, ${now}) LIMIT 1`;
  return row && standingIn(row, now);
}

function standingIn(row: StandingRow, now: Date): Standing {
  const { has_profile, grown_up_on: grownUpOn, both_steps: bothSteps, suspended, grants } = row;
  const profile = has_profile ? { grownUpOn } : null;
  return standingOf({ profile, grants, bothSteps, suspended }, dayInBulgaria(now));
}
