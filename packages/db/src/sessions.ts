import {
  dayInBulgaria,
  standingOf,
  type Grant,
  type Member,
  type Standing,
} from '@rodnapamet/domain';
import type { SystemTransaction } from './database.ts';
import type { Prisma, PrismaClient } from './generated/client.ts';
import { measured } from './measured.ts';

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
  use: (tokenHash, now) =>
    measured('database', async () => {
      const [row] = await app.$queryRaw<(StandingRow & { session: string; member: string })[]>`
        SELECT * FROM use_session(${tokenHash}, ${now}) LIMIT 1`;
      if (!row) return undefined;
      const { member, session } = row;
      return { member: { kind: 'member', id: member }, session, standing: standingIn(row, now) };
    }),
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

/**
 * What a member may do who is not here at the moment, for what our programs do in their name. Nobody has
 * shown us two things now, so the roles of our team do not count.
 */
export async function standingOfMember(
  tx: SystemTransaction,
  member: string,
  now: Date,
): Promise<Standing | undefined> {
  const [row] = await (tx as Prisma.TransactionClient).$queryRaw<StandingRow[]>`
    SELECT
      profile.member_id IS NOT NULL AS has_profile,
      profile.grown_up_on::text,
      false AS both_steps,
      EXISTS (
        SELECT FROM suspension
        WHERE suspension.member_id = member.id AND ended_at IS NULL
          AND (until IS NULL OR until > ${now})
      ) AS suspended,
      (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'role', role, 'settlement', settlement, 'hadApp', false
        )), '[]')
        FROM role_grant WHERE role_grant.member_id = member.id AND ended_at IS NULL
      ) AS grants
    FROM member LEFT JOIN profile ON profile.member_id = member.id
    WHERE member.id = ${member}::uuid LIMIT 1`;
  return row && standingIn(row, now);
}

function standingIn(row: StandingRow, now: Date): Standing {
  const { has_profile, grown_up_on: grownUpOn, both_steps: bothSteps, suspended, grants } = row;
  const profile = has_profile ? { grownUpOn } : null;
  return standingOf({ profile, grants, bothSteps, suspended }, dayInBulgaria(now));
}
