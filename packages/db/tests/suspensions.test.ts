import { createHash, randomUUID } from 'node:crypto';
import { VISITOR, type Member } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { standingNow, standingOfMember } from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const NOON = new Date('2027-03-01T10:00:00Z');
const DAY = 24 * 60 * 60_000;
const later = (days: number) => new Date(NOON.getTime() + days * DAY);
const TOKEN = createHash('sha256').update('ana').digest();
const TEAM = randomUUID();
const WHY = 'Three times in one day.';

let db: TestDatabase;
let ana: Member;

beforeEach(async () => {
  db = await testDatabase();
  ana = await join();
});

async function join(): Promise<Member> {
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  return member;
}

const suspend = (more: { memberId?: string; beganAt?: Date; until?: Date } = {}, endedAt?: Date) =>
  db.withSystem('Test', async (tx) => {
    const id = randomUUID();
    const decision = { ground: 'rules', cause: 'report', explanation: WHY } as const;
    await tx.suspension.createMany({
      data: { id, memberId: ana.id, ...decision, beganAt: NOON, beganBy: TEAM, ...more },
    });
    if (!endedAt) return;
    await tx.suspension.updateMany({ where: { id }, data: { endedAt, endedBy: TEAM } });
  });

describe('a request and work that gives power away', () => {
  async function isSuspended() {
    const session = randomUUID();
    await db.withSystem('Test', (tx) =>
      tx.session.createMany({
        data: {
          ...{ id: session, memberId: ana.id, tokenHash: TOKEN, kind: 'web', device: 'Firefox' },
          ...{ createdAt: NOON, lastUsedAt: NOON, idleSeconds: 86_400 },
          ...{ expiresAt: later(1), endsAt: later(1) },
        },
      }),
    );
    const asked = await db.sessions.use(TOKEN, NOON);
    const now = await db.withSystem('Test', (tx) =>
      standingNow(tx, { member: ana, session }, NOON),
    );
    const away = await db.withSystem('Test', (tx) => standingOfMember(tx, ana.id, NOON));
    expect(asked?.standing.suspended).toBe(now?.suspended);
    expect(away?.suspended).toBe(now?.suspended);
    return now?.suspended;
  }

  it.each([
    [true, 'until our team ends it', () => suspend()],
    [true, 'until the day that was named', () => suspend({ until: later(1) })],
    [false, 'after that day', () => suspend({ beganAt: later(-2), until: NOON })],
    [false, 'once our team has ended it', () => suspend({ until: later(1) }, NOON)],
    [
      false,
      'because of what somebody else did',
      async () => suspend({ memberId: (await join()).id }),
    ],
    [
      true,
      'again, after an earlier one',
      async () => {
        await suspend({ beganAt: later(-9), until: later(-8) });
        await suspend();
      },
    ],
  ])('learn that a member is suspended (%s) %s', async (answer, _, before) => {
    await before();
    expect(await isSuspended()).toBe(answer);
  });
});

it('is read by the member, without who decided it, and by nobody else', async () => {
  await suspend();
  const select = { ground: true, cause: true, explanation: true, until: true } as const;
  const seenBy = (viewer: Member | typeof VISITOR) =>
    db.withViewer(viewer, (tx) => tx.suspension.findMany({ select, take: 5 }));
  expect(await seenBy(ana)).toEqual([
    { ground: 'rules', cause: 'report', explanation: WHY, until: null },
  ]);
  expect(await seenBy(await join())).toEqual([]);
  expect(await seenBy(VISITOR)).toEqual([]);

  const decider = db.withViewer(ana, (tx) => tx.suspension.findMany({ take: 5 }));
  await expect(decider).rejects.toThrow('permission denied');
  const freed = db.withViewer(ana, (tx) => tx.suspension.updateMany({ data: { endedAt: NOON } }));
  await expect(freed).rejects.toThrow('permission denied');
});

describe('whatever our code does, the database refuses', () => {
  const ID = randomUUID();
  const values = (rest: string) =>
    `INSERT INTO suspension VALUES ('${ID}', '${ID}', 'law', 'team', ${rest})`;

  it.each([
    ['one without a reason', values(`'Because.', now(), '${TEAM}'`)],
    ['one that somebody gives themselves', values(`'${WHY}', now(), '${ID}'`)],
    [
      'one that somebody ends for themselves',
      values(`'${WHY}', now(), '${TEAM}', NULL, now(), '${ID}'`),
    ],
    ['one that is over before it begins', values(`'${WHY}', now(), '${TEAM}', '2020-01-01'`)],
    [
      'an end before the beginning',
      values(`'${WHY}', now(), '${TEAM}', NULL, '2020-01-01', '${TEAM}'`),
    ],
    ['an end by nobody', values(`'${WHY}', now(), '${TEAM}', NULL, now()`)],
  ])('%s', async (_, sql) => {
    await expect(db.admin.query(sql)).rejects.toThrow('check constraint');
  });

  it('other words than those which the member has read', async () => {
    await suspend();
    const change = db.withSystem('Test', (tx) =>
      tx.suspension.updateMany({ data: { explanation: 'Something else altogether.' } }),
    );
    await expect(change).rejects.toThrow('permission denied');
  });
});

it('is forgotten a year after its end, whoever ended it', async () => {
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  await suspend({ beganAt: ago(400), until: ago(366) });
  await suspend({ beganAt: ago(400) }, ago(366));
  await suspend({ beganAt: ago(400), until: ago(364) });
  await suspend({ beganAt: ago(400) }, ago(364));
  await suspend({ beganAt: ago(400) });
  await db.deliveries.tidy();
  const { rows } = await db.admin.query('SELECT 1 FROM suspension');
  expect(rows).toHaveLength(3);
});
