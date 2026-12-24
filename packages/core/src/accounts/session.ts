import { randomUUID } from 'node:crypto';
import { Refusal, type OpenSession } from '@rodnapamet/contracts';
import type {
  Database,
  Recognised,
  SignedIn,
  SystemTransaction,
  ViewerTransaction,
} from '@rodnapamet/db';
import { MOST_SESSIONS, SESSION_DAYS, type Member, type SessionKind } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { hashOfToken, newSessionToken } from './tokens.ts';

const DAY_SECONDS = 86_400;

/** Where somebody signs in. */
export interface Device {
  readonly kind: SessionKind;
  /** So that members recognise it in their list. Empty if it is unknown. */
  readonly name: string;
  /** With which it is signed in already. That session ends, so that none is left behind. */
  readonly session?: string | undefined;
}

/** The token leaves us once, for the device. */
export interface NewSession {
  readonly token: string;
  /** After this moment the token is of no use in any case. */
  readonly endsAt: Date;
}

/**
 * Starts a session. Whoever calls it has made sure who the member is, in the same transaction, and says
 * whether by both steps: roles of our team count only then.
 */
export async function beginSession(
  tx: SystemTransaction,
  memberId: string,
  { kind, name, session }: Device,
  now: Date,
  { bothSteps = false } = {},
): Promise<NewSession> {
  const token = newSessionToken();
  const { idle, longest } = SESSION_DAYS[kind];
  const after = (days: number) => new Date(now.getTime() + days * DAY_SECONDS * 1000);
  const old = await tx.session.findMany({
    where: { memberId },
    orderBy: { lastUsedAt: 'desc' },
    skip: MOST_SESSIONS - 1,
    take: MOST_SESSIONS,
    select: { id: true },
  });
  const ended = [...old.map(({ id }) => id), ...(session === undefined ? [] : [session])];
  await tx.session.deleteMany({ where: { id: { in: ended } } });
  await tx.session.createMany({
    data: {
      id: randomUUID(),
      memberId,
      tokenHash: Uint8Array.from(hashOfToken(token)),
      kind,
      device: name,
      createdAt: now,
      lastUsedAt: now,
      idleSeconds: idle * DAY_SECONDS,
      expiresAt: after(idle),
      endsAt: after(longest),
      bothSteps,
    },
  });
  return { token, endsAt: after(longest) };
}

export interface SessionTools {
  readonly database: Pick<Database, 'sessions' | 'withViewer'>;
  readonly clock: Clock;
}

/** Whose token it is. Each request asks this. */
export const recognise = (
  token: string,
  { database, clock }: SessionTools,
): Promise<Recognised | undefined> => database.sessions.use(hashOfToken(token), clock.now());

/** The devices on which a member is signed in, the one used last at the top. */
export const sessionsOf = (
  { member, session }: SignedIn,
  { database, clock }: SessionTools,
): Promise<OpenSession[]> =>
  database.withViewer(member, (tx) => readSessions(tx, session, clock.now()));

/** All that the viewer may see, which are their own. */
export async function readSessions(
  tx: ViewerTransaction,
  current: string,
  now: Date,
): Promise<OpenSession[]> {
  const sessions = await tx.session.findMany({
    where: { expiresAt: { gt: now } },
    orderBy: { lastUsedAt: 'desc' },
    take: MOST_SESSIONS,
    select: { id: true, kind: true, device: true, createdAt: true, lastUsedAt: true },
  });
  return sessions.map(({ createdAt, lastUsedAt, ...each }) => ({
    ...each,
    isCurrent: each.id === current,
    createdAt: createdAt.toISOString(),
    lastUsedAt: lastUsedAt.toISOString(),
  }));
}

/** Signs one device out. Only the member's own can be ended: see the policy of the table. */
export async function endSession(member: Member, id: string, tools: SessionTools): Promise<void> {
  if ((await end(member, id, tools)) === 0) throw new Refusal('not_found');
}

/** Signs this device out. It does not matter if somebody did so a moment ago from another. */
export async function signOut({ member, session }: SignedIn, tools: SessionTools): Promise<void> {
  await end(member, session, tools);
}

const end = async (member: Member, id: string, { database }: SessionTools) =>
  (await database.withViewer(member, (tx) => tx.session.deleteMany({ where: { id } }))).count;

/** Signs all other devices out. */
export async function endOtherSessions(
  { member, session }: SignedIn,
  { database }: SessionTools,
): Promise<void> {
  await database.withViewer(member, (tx) =>
    tx.session.deleteMany({ where: { id: { not: session } } }),
  );
}
