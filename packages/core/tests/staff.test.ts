import { randomUUID } from 'node:crypto';
import { plantSettlements } from '@rodnapamet/db/testing/planters';
import type { Role } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../messages/bg.json' with { type: 'json' };
import {
  appoint,
  dismiss,
  makeAdmin,
  signEverybodyOut,
  signMemberOut,
  type RoleOfMember,
} from '../src/staff.ts';
import { removeApp } from '../src/accounts/index.ts';
import { accounts, EMAIL, halfOf, PASSWORD } from './accounts/tools.ts';

const IVA = 'iva@example.org';
const TRUSTED = { role: 'trusted', settlement: null } as const;
const MODERATOR = { role: 'moderator', settlement: null } as const;
const ADMIN = { role: 'admin', settlement: null } as const;
const STEWARD = { role: 'steward', settlement: '1' } as const;

/** Ana, who becomes the first admin, and Iva, who has an ordinary account. */
async function team() {
  const all = await accounts();
  const { tools, database, join, signedIn, addApp } = all;
  const sessions = { ana: await join(EMAIL), iva: await join(IVA) };
  const ana = () => signedIn(sessions.ana);
  const iva = () => signedIn(sessions.iva);
  const member = { ana: (await ana()).member.id, iva: (await iva()).member.id };
  for (const id of Object.values(member)) {
    await database.admin.query(`INSERT INTO profile (member_id, name) VALUES ($1, 'Име')`, [id]);
  }
  await plantSettlements(database, '1', '2');
  const { app } = await addApp(sessions.ana);
  await makeAdmin(EMAIL, tools);

  const roles = async (who: typeof ana) => (await who()).standing.roles;
  const grants = async (id: string) => {
    const { rows } = await database.admin.query<{ role: Role; by: string | null; ended: boolean }>(
      `SELECT role, granted_by AS by, ended_at IS NOT NULL AS ended FROM role_grant
       WHERE member_id = $1 ORDER BY granted_at, ended_at`,
      [id],
    );
    return rows;
  };
  return { ...all, sessions, ana, iva, member, app, roles, grants };
}

describe('the first admin', () => {
  it('is made on the server, once they have an app', async () => {
    const { tools, join, addApp, signedIn } = await accounts();
    const session = await join();
    expect(await makeAdmin(EMAIL, tools)).toBe('no_app');
    await addApp(session);
    expect(await makeAdmin(` ${EMAIL.toUpperCase()}`, tools)).toBe('done');
    expect((await signedIn(session)).standing.roles).toEqual(['admin']);
  });

  it.each(['nobody@example.org', 'not an address'])('is not "%s"', async (address) => {
    const { tools } = await accounts();
    expect(await makeAdmin(address, tools)).toBe('nobody');
  });

  it('gets the role again after another app, and then nobody has it twice', async () => {
    const { ana, tools, addApp, sessions, clock, roles, grants, member } = await team();
    await removeApp(await ana(), tools);
    clock.advance(1);
    await addApp(sessions.ana);
    expect(await roles(ana)).toEqual([]);
    await makeAdmin(EMAIL, tools);
    expect(await roles(ana)).toEqual(['admin']);
    expect(await grants(member.ana)).toEqual([
      { role: 'admin', by: null, ended: true },
      { role: 'admin', by: null, ended: false },
    ]);
  });
});

describe('a role of our team', () => {
  it('goes with the app', async () => {
    const { ana, tools, enter, signedIn, roles } = await team();
    await removeApp(await ana(), tools);
    expect(await roles(ana)).toEqual([]);
    expect((await signedIn(await enter())).standing.roles).toEqual([]);
  });

  it('counts after a code of the app, and after a passkey', async () => {
    const { enter, finish, app, makePasskey, enterByPasskey, signedIn, sessions } = await team();
    const { session: afterCode } = await finish(await halfOf(enter()), app());
    const passkey = await makePasskey(sessions.ana);
    const { session: afterPasskey } = await enterByPasskey(passkey);
    for (const session of [afterCode, afterPasskey]) {
      expect((await signedIn(session)).standing.roles).toEqual(['admin']);
    }
  });
});

describe('an admin', () => {
  it('gives roles to others, and takes them away', async () => {
    const { ana, iva, member, tools, clock, grants } = await team();
    const { iva: memberId } = member;
    await appoint(await ana(), { memberId, ...TRUSTED }, tools);
    await appoint(await ana(), { memberId, ...STEWARD }, tools);
    expect((await iva()).standing.roles.toSorted()).toEqual(['steward', 'trusted']);
    expect((await iva()).standing.stewardOf).toEqual(['1']);

    clock.advance(1);
    await dismiss(await ana(), { memberId, ...STEWARD }, tools);
    expect((await iva()).standing).toMatchObject({ roles: ['trusted'], stewardOf: [] });
    expect((await grants(memberId)).every(({ by }) => by === member.ana)).toBe(true);
    const again = dismiss(await ana(), { memberId, ...STEWARD }, tools);
    await expect(again).rejects.toMatchObject({ code: 'not_found' });
  });

  it('has the member hear of it, each time with the roles that they have now', async () => {
    const { ana, member, tools, clock, notices, post } = await team();
    const { iva: memberId } = member;
    await notices();
    const heard = async () => {
      const { letters } = await notices();
      expect(letters).toEqual([{ to: IVA, subject: bg.account.rolesChanged.subject }]);
      return /Роли сега: (.*)\./u.exec(post.letters.at(-1)?.text ?? '')?.[1];
    };
    await appoint(await ana(), { memberId, ...STEWARD }, tools);
    expect(await heard()).toBe('отговорник за населено място');
    await appoint(await ana(), { memberId, ...STEWARD, settlement: '2' }, tools);
    expect(await heard()).toBe('отговорник за населено място');
    await appoint(await ana(), { memberId, ...TRUSTED }, tools);
    expect(await heard()).toBe('доверен сътрудник, отговорник за населено място');

    clock.advance(1);
    for (const settlement of ['1', '2']) {
      await dismiss(await ana(), { memberId, role: 'steward', settlement }, tools);
      await heard();
    }
    await dismiss(await ana(), { memberId, ...TRUSTED }, tools);
    expect(await heard()).toBe('няма');
  });

  it('is written down with what they gave and took', async () => {
    const { ana, member, tools, clock, database } = await team();
    const { iva: memberId } = member;
    await appoint(await ana(), { memberId, ...TRUSTED }, tools);
    clock.advance(1);
    await dismiss(await ana(), { memberId, ...TRUSTED }, tools);
    const { rows } = await database.admin.query<{ done: string }>(
      `SELECT action || ': ' || reason AS done FROM audit_log
       WHERE subject_id = $1 AND member_id = $2 ORDER BY created_at`,
      [memberId, member.ana],
    );
    expect(rows.map(({ done }) => done)).toEqual(['role_given: trusted', 'role_taken: trusted']);
    // The first admin was made by nobody of our team, and that stands there as well.
    const first = await database.admin.query(
      "SELECT member_id FROM audit_log WHERE action = 'roles_changed' AND subject_id = $1",
      [member.ana],
    );
    expect(first.rows).toEqual([{ member_id: null }]);
  });

  it('takes nobody into our team who has no app', async () => {
    const { ana, member, sessions, addApp, iva, tools, roles } = await team();
    const wanted = { memberId: member.iva, ...MODERATOR };
    await expect(appoint(await ana(), wanted, tools)).rejects.toMatchObject({ code: 'conflict' });
    await addApp(sessions.iva);
    await appoint(await ana(), wanted, tools);
    expect(await roles(iva)).toEqual(['moderator']);
  });

  it('changes nothing about themselves', async () => {
    const { ana, member, tools } = await team();
    const own: RoleOfMember = { memberId: member.ana, ...ADMIN };
    await expect(appoint(await ana(), own, tools)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(dismiss(await ana(), own, tools)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('hears that somebody is not there', async () => {
    const { ana, tools } = await team();
    const nobody = { memberId: randomUUID(), ...TRUSTED };
    await expect(appoint(await ana(), nobody, tools)).rejects.toMatchObject({ code: 'not_found' });
    await expect(dismiss(await ana(), nobody, tools)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('cannot use what they were allowed a moment ago', async () => {
    const { ana, member, tools, takeBack } = await team();
    const before = await ana();
    await takeBack(EMAIL, `${PASSWORD} и още`);
    const wanted = { memberId: member.iva, ...TRUSTED };
    await expect(appoint(before, wanted, tools)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('stays, when two of them dismiss each other in the same moment', async () => {
    const { ana, iva, member, sessions, addApp, tools, roles } = await team();
    await addApp(sessions.iva);
    await appoint(await ana(), { memberId: member.iva, ...ADMIN }, tools);
    const [both, other] = await Promise.all([ana(), iva()]);
    const ends = await Promise.allSettled([
      dismiss(both, { memberId: member.iva, ...ADMIN }, tools),
      dismiss(other, { memberId: member.ana, ...ADMIN }, tools),
    ]);
    expect(ends.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect([...(await roles(ana)), ...(await roles(iva))]).toEqual(['admin']);
  });
});

it('gives nobody else the power to appoint', async () => {
  const { ana, iva, member, sessions, addApp, tools } = await team();
  await addApp(sessions.iva);
  const wanted = { memberId: member.ana, ...TRUSTED };
  await expect(appoint(await iva(), wanted, tools)).rejects.toMatchObject({ code: 'forbidden' });
  await appoint(await ana(), { memberId: member.iva, ...MODERATOR }, tools);
  await expect(appoint(await iva(), wanted, tools)).rejects.toMatchObject({ code: 'forbidden' });
  await expect(dismiss(await iva(), wanted, tools)).rejects.toMatchObject({ code: 'forbidden' });
});

describe('from the server', () => {
  it('a member is signed out everywhere, also where only the code was missing', async () => {
    const { ana, member, sessions, tools, app, enter, finish, signedIn, database } = await team();
    const half = await halfOf(enter());
    expect(await signMemberOut(` ${EMAIL.toUpperCase()}`, tools)).toBe(1);
    await expect(ana()).rejects.toThrow('ended');
    await expect(finish(half, app())).rejects.toMatchObject({ code: 'not_found' });
    await signedIn(sessions.iva);
    const { rows } = await database.admin.query(
      "SELECT member_id, subject_id FROM audit_log WHERE action = 'signed_out'",
    );
    expect(rows).toEqual([{ member_id: null, subject_id: member.ana }]);
  });

  it('is found by the telephone as well, and nobody else is', async () => {
    const { enterByPhone, tools, signedIn } = await accounts();
    const session = await enterByPhone();
    expect(await signMemberOut('0881 234 567', tools)).toBe(1);
    await expect(signedIn(session)).rejects.toThrow('ended');
    for (const contact of ['+359 881 234 567 1', 'nobody@example.org', 'everybody']) {
      expect(await signMemberOut(contact, tools)).toBeUndefined();
    }
  });

  it('everybody is signed out at once', async () => {
    const { ana, iva, tools, app, enter, finish } = await team();
    const half = await halfOf(enter());
    expect(await signEverybodyOut(tools)).toBe(2);
    await expect(ana()).rejects.toThrow('ended');
    await expect(iva()).rejects.toThrow('ended');
    await expect(finish(half, app())).rejects.toMatchObject({ code: 'not_found' });
    expect(await signEverybodyOut(tools)).toBe(0);
  });
});
