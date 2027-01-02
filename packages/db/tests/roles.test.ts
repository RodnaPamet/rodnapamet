import { createHash, randomUUID } from 'node:crypto';
import { VISITOR, type Member, type Role } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { standingNow, standingOfMember } from '../src/index.ts';
import { nameOf, PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const NOON = new Date('2027-03-01T10:00:00Z');
const later = (minutes: number) => new Date(NOON.getTime() + minutes * 60_000);
const YEAR_AND_A_DAY = 366 * 24 * 60;
const TOKEN = createHash('sha256').update('ana').digest();

let db: TestDatabase;
let ana: Member;

beforeEach(async () => {
  db = await testDatabase();
  ana = await join();
  await plantSettlements(db, '1', '2');
});

async function join(): Promise<Member> {
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  return member;
}

async function signIn(bothSteps: boolean) {
  const session = randomUUID();
  const { id: memberId } = ana;
  await db.withSystem('Test', (tx) =>
    tx.session.createMany({
      data: {
        ...{ id: session, memberId, tokenHash: TOKEN, kind: 'web', device: 'Firefox', bothSteps },
        ...{ createdAt: NOON, lastUsedAt: NOON, idleSeconds: 86_400 },
        ...{ expiresAt: later(1440), endsAt: later(1440) },
      },
    }),
  );
  return { member: ana, session };
}

const addApp = (confirmedAt: Date | null) =>
  db.withSystem('Test', (tx) =>
    tx.authenticator.createMany({
      data: {
        ...{ memberId: ana.id, secret: new Uint8Array(48), createdAt: NOON, confirmedAt },
        lastStep: confirmedAt && 1,
      },
    }),
  );

const give = (role: Role, more: { settlement?: string; grantedAt?: Date } = {}, endedAt?: Date) =>
  db.withSystem('Test', async (tx) => {
    const id = randomUUID();
    await tx.roleGrant.createMany({
      data: { id, memberId: ana.id, role, grantedAt: NOON, ...more },
    });
    if (endedAt) await tx.roleGrant.updateMany({ where: { id }, data: { endedAt } });
  });

const whatAnaMay = async () => (await db.sessions.use(TOKEN, NOON))?.standing;

describe('a request', () => {
  it('knows nothing about a member who has said nothing', async () => {
    await signIn(false);
    expect(await whatAnaMay()).toEqual({
      ...{ age: 'unknown', suspended: false },
      ...{ roles: [], stewardOf: [] },
    });
  });

  it.each([
    ['young', 'until the day before they turn 18', '2027-03-02'],
    ['grown', 'from that day on', '2027-03-01'],
    ['grown', 'if they were grown up when they came', null],
  ])('treats a member as %s %s', async (age, _, grownUpOn) => {
    await signIn(false);
    const sql = 'INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, $2, $3)';
    await db.admin.query(sql, [ana.id, 'Ана', grownUpOn]);
    expect(await whatAnaMay()).toMatchObject({ age });
  });

  it('knows the roles that have not ended, and only of whoever asks', async () => {
    await signIn(false);
    await give('trusted');
    await give('steward', { settlement: '1' });
    await give('steward', { settlement: '2' }, later(5));
    await PLANTERS['role_grant']?.(db, newMember());
    const { roles, stewardOf } = (await whatAnaMay()) ?? {};
    expect(roles?.toSorted()).toEqual(['steward', 'trusted']);
    expect(stewardOf).toEqual(['1']);
  });

  it.each([
    ['counts', 'with both steps and an app from before the role', true, later(-1)],
    ['counts', 'when both came at the same moment', true, NOON],
    ['does not count', 'after a password alone', false, later(-1)],
    ['does not count', 'when the app came after the role', true, later(1)],
    ['does not count', 'when the app never made a code', true, null],
    ['does not count', 'without an app', true, undefined],
  ])('to a role of our team %s %s', async (answer, _, bothSteps, appSince) => {
    await signIn(bothSteps);
    await give('moderator');
    if (appSince !== undefined) await addApp(appSince);
    expect((await whatAnaMay())?.roles).toEqual(answer === 'counts' ? ['moderator'] : []);
  });
});

it('tells what somebody may do at this very moment, while the session lasts', async () => {
  const signedIn = await signIn(false);
  const ask = () => db.withSystem('Test', (tx) => standingNow(tx, signedIn, NOON));
  await give('trusted');
  expect(await ask()).toMatchObject({ roles: ['trusted'] });
  await db.withSystem('Test', (tx) => tx.session.deleteMany({ where: { memberId: ana.id } }));
  expect(await ask()).toBeUndefined();
});

it('tells what a member may do who is away, without the power that needs both steps', async () => {
  const ask = () => db.withSystem('Test', (tx) => standingOfMember(tx, ana.id, NOON));
  expect(await ask()).toEqual({ age: 'unknown', suspended: false, roles: [], stewardOf: [] });
  await PLANTERS['profile']?.(db, ana);
  await addApp(later(-1));
  await give('moderator');
  await give('trusted');
  expect(await ask()).toMatchObject({ age: 'young', roles: ['trusted'] });

  const nobody = { ...ana, id: randomUUID() };
  const gone = db.withSystem('Test', (tx) => standingOfMember(tx, nobody.id, NOON));
  expect(await gone).toBeUndefined();
});

describe('a member', () => {
  const names = (viewer: Member) =>
    db.withViewer(viewer, async (tx) =>
      (await tx.profile.findMany({ take: 5 })).map(({ name }) => name),
    );

  it('writes only their own name, and nothing about their age', async () => {
    const boris = newMember();
    await PLANTERS['profile']?.(db, boris);
    const { id: memberId } = ana;
    const profile = { memberId, name: 'Ана' };
    const filledIn = db.withViewer(ana, (tx) => tx.profile.createMany({ data: profile }));
    await expect(filledIn).rejects.toThrow('permission denied');

    await db.withSystem('Test', (tx) => tx.profile.createMany({ data: profile }));
    await db.withViewer(ana, (tx) => tx.profile.updateMany({ data: { name: 'Ани' } }));
    expect(await names(ana)).toEqual(['Ани']);
    expect(await names(boris)).toEqual([nameOf(boris)]);
    const older = db.withViewer(ana, (tx) => tx.profile.updateMany({ data: { grownUpOn: null } }));
    await expect(older).rejects.toThrow('permission denied');
  });

  it('sees what they may have more than others, and gives themselves nothing', async () => {
    await PLANTERS['extra_allowance']?.(db, newMember());
    const extra = { id: randomUUID(), memberId: ana.id, kind: 'trees', amount: 50 } as const;
    const data = { ...extra, grantedAt: NOON };
    const taken = db.withViewer(ana, (tx) => tx.extraAllowance.createMany({ data }));
    await expect(taken).rejects.toThrow('permission denied');
    await db.withSystem('Test', (tx) => tx.extraAllowance.createMany({ data }));
    const seen = await db.withViewer(ana, (tx) => tx.extraAllowance.findMany({ take: 5 }));
    expect(seen).toEqual([{ ...data, until: null }]);
  });

  it('has more than others until our code ends it, which changes nothing else of it', async () => {
    const extra = { id: randomUUID(), memberId: ana.id, kind: 'gigabytes', amount: 50 } as const;
    const where = { id: extra.id };
    await db.withSystem('Test', async (tx) => {
      await tx.extraAllowance.createMany({ data: { ...extra, grantedAt: NOON } });
      await tx.extraAllowance.updateMany({ where, data: { until: later(1) } });
    });
    const ended = { ...extra, grantedAt: NOON, until: later(1) };
    const seen = await db.withViewer(ana, (tx) => tx.extraAllowance.findMany({ take: 5 }));
    expect(seen).toEqual([ended]);
    const more = db.withSystem('Test', (tx) =>
      tx.extraAllowance.updateMany({ where, data: { amount: 500 } }),
    );
    await expect(more).rejects.toThrow('permission denied');
    const mine = db.withViewer(ana, (tx) =>
      tx.extraAllowance.updateMany({ where, data: { until: null } }),
    );
    await expect(mine).rejects.toThrow('permission denied');
  });

  it('sees which roles they have, but not who gave them, and gives none', async () => {
    await give('trusted');
    const select = { role: true, settlement: true, grantedAt: true, endedAt: true } as const;
    const seenBy = (viewer: Member | typeof VISITOR) =>
      db.withViewer(viewer, (tx) => tx.roleGrant.findMany({ select, take: 5 }));
    expect(await seenBy(ana)).toEqual([
      { role: 'trusted', settlement: null, grantedAt: NOON, endedAt: null },
    ]);
    expect(await seenBy(await join())).toEqual([]);
    expect(await seenBy(VISITOR)).toEqual([]);

    const giver = db.withViewer(ana, (tx) => tx.roleGrant.findMany({ take: 5 }));
    await expect(giver).rejects.toThrow('permission denied');
    const data = { id: randomUUID(), memberId: ana.id, role: 'admin' as const, grantedAt: NOON };
    const taken = db.withViewer(ana, (tx) => tx.roleGrant.createMany({ data }));
    await expect(taken).rejects.toThrow('permission denied');
  });
});

describe('whatever our code does, the database refuses', () => {
  const ID = randomUUID();
  const values = (rest: string) => `INSERT INTO role_grant VALUES ('${ID}', '${ID}', ${rest})`;

  it.each([
    ['a role that somebody gives themselves', values(`'admin', NULL, now(), '${ID}'`)],
    ['a steward of nothing', values(`'steward', NULL, now()`)],
    ['a steward of a settlement without a name', values(`'steward', '', now()`)],
    ['an admin of one settlement', values(`'admin', '1', now()`)],
    ['a role that ends before it begins', values(`'admin', NULL, now(), NULL, '2020-01-01'`)],
    ['an end without a time', values(`'admin', NULL, now(), NULL, NULL, '${ID}'`)],
    ['a profile without a name', `INSERT INTO profile VALUES ('${ID}', '')`],
    [
      'less than nothing',
      `INSERT INTO extra_allowance VALUES ('${ID}', '${ID}', 'trees', 0, now())`,
    ],
  ])('%s', async (_, sql) => {
    await expect(db.admin.query(sql)).rejects.toThrow('check constraint');
  });

  it('the same role twice, until the first has ended', async () => {
    await give('admin', {}, later(1));
    await give('admin', { grantedAt: later(1) });
    await expect(give('admin', { grantedAt: later(2) })).rejects.toThrow('Unique constraint');
    await give('steward', { settlement: '1' });
    await give('steward', { settlement: '2' });
    await expect(give('steward', { settlement: '1' })).rejects.toThrow('Unique constraint');
  });

  it('a change of what was given and by whom', async () => {
    await give('trusted');
    const change = db.withSystem('Test', (tx) =>
      tx.roleGrant.updateMany({ where: { memberId: ana.id }, data: { role: 'admin' } }),
    );
    await expect(change).rejects.toThrow('permission denied');
  });
});

describe('tidying up', () => {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  it('removes a role a year after its end', async () => {
    const grantedAt = ago(2 * YEAR_AND_A_DAY);
    await give('trusted', { grantedAt }, ago(YEAR_AND_A_DAY));
    await give('trusted', { grantedAt }, ago(YEAR_AND_A_DAY - 2880));
    await give('trusted', { grantedAt });
    await db.deliveries.tidy();
    const { rows } = await db.admin.query('SELECT 1 FROM role_grant');
    expect(rows).toHaveLength(2);
  });

  it('forgets on which day somebody turned 18, once it has come', async () => {
    const boris = await join();
    const sql = `INSERT INTO profile (member_id, name, grown_up_on)
      VALUES ($1, 'Ана', now()::date - 2), ($2, 'Борис', now()::date + 2)`;
    await db.admin.query(sql, [ana.id, boris.id]);
    await db.deliveries.tidy();
    const { rows } = await db.admin.query('SELECT name FROM profile WHERE grown_up_on IS NOT NULL');
    expect(rows).toEqual([{ name: 'Борис' }]);
  });
});
