import { randomUUID } from 'node:crypto';
import type { OpeningPurpose } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { leave } from '../../src/accounts/index.ts';
import { dismiss } from '../../src/staff.ts';
import { NUMBER } from '../accounts/tools.ts';
import { BOYAN, OPENING, team } from './tools.ts';

const NOBODY = 'nobody@example.org';
const FORBIDDEN = { code: 'forbidden' };

describe('finding an account', () => {
  it('takes what its member has told us, and says only that it is there', async () => {
    const { find, change, iva, boyan } = await team();
    await change(boyan.session, { phone: NUMBER });
    const found = {
      id: boyan.id,
      since: '2027-03-01T08:00:00.000Z',
      roles: [],
      leavesAt: null,
      isSuspended: false,
      isYou: false,
      space: { used: 0, gigabytes: 20, until: null },
    };
    expect(await find(iva, { by: 'email', email: BOYAN })).toEqual(found);
    expect(await find(iva, { by: 'phone', phone: NUMBER })).toEqual(found);
    expect(await find(iva, { by: 'id', id: boyan.id })).toEqual(found);
  });

  it('shows who is of our team, and who is about to go', async () => {
    const { find, ana, iva, boyan, tools } = await team();
    await leave(await boyan.now(), { itemsStay: false }, tools);
    expect(await find(iva, { by: 'id', id: ana.id })).toMatchObject({
      roles: [{ role: 'admin', settlement: null }],
    });
    expect(await find(iva, { by: 'id', id: boyan.id })).toMatchObject({
      leavesAt: '2027-03-15T08:01:00.000Z',
    });
  });

  it('says when it is the account of whoever looks', async () => {
    const { find, iva } = await team();
    expect(await find(iva, { by: 'id', id: iva.id })).toMatchObject({ isYou: true });
  });

  it('is written down, also when nobody was there, but not for what somebody looked', async () => {
    const { find, record, ana, iva, boyan } = await team();
    await find(iva, { by: 'email', email: BOYAN });
    expect(await find(iva, { by: 'email', email: NOBODY })).toBeNull();
    const { acts } = await record(ana, { by: iva.id });
    expect(acts.map(({ action, to }) => ({ action, to }))).toEqual([
      { action: 'member_sought', to: null },
      { action: 'member_sought', to: boyan.id },
    ]);
    expect(JSON.stringify(acts)).not.toContain('@');
  });
});

describe('opening an account', () => {
  it('shows who it is and how they sign in', async () => {
    const { open, change, makePasskey, addApp, iva, boyan, database } = await team();
    await change(boyan.session, { phone: NUMBER });
    await makePasskey(boyan.session);
    await addApp(boyan.session);
    await database.admin.query(
      `INSERT INTO outside_identity (provider, subject, member_id, created_at)
       VALUES ('google', '1', $1, now())`,
      [boyan.id],
    );

    expect(await open(iva, boyan.id)).toEqual({
      id: boyan.id,
      since: '2027-03-01T08:00:00.000Z',
      language: 'bg',
      email: BOYAN,
      phone: NUMBER,
      name: 'Боян Примеров',
      age: 'grown',
      entrance: {
        hasPassword: true,
        appSince: '2027-03-01T08:01:00.001Z',
        recoveryCodesLeft: 10,
        passkeys: 1,
        providers: ['google'],
      },
      lastUsedAt: '2027-03-01T08:00:00.000Z',
      roles: [],
      leavesAt: null,
      isDeathReported: false,
      suspension: null,
      recovery: null,
    });
  });

  it('works for an account with nothing in it', async () => {
    const { open, enterByPhone, signedIn, iva, database } = await team();
    const { id } = (await signedIn(await enterByPhone())).member;
    await database.admin.query('DELETE FROM session WHERE member_id = $1', [id]);
    expect(await open(iva, id)).toMatchObject({
      email: null,
      name: null,
      age: 'unknown',
      entrance: { hasPassword: false, appSince: null, passkeys: 0, providers: [] },
      lastUsedAt: null,
    });
  });

  it('says that somebody is still young, and since when their account is about to go', async () => {
    const { open, iva, boyan, tools, database } = await team();
    await database.admin.query(
      "UPDATE profile SET grown_up_on = '2027-03-02' WHERE member_id = $1",
      [boyan.id],
    );
    await leave(await boyan.now(), { itemsStay: false }, tools);
    expect(await open(iva, boyan.id)).toMatchObject({
      age: 'young',
      leavesAt: '2027-03-15T08:01:00.000Z',
      isDeathReported: false,
    });
  });

  it('is seen by the rest of the team, with its reason', async () => {
    const { open, record, ana, iva, boyan } = await team();
    await open(iva, boyan.id);
    const { acts } = await record(ana, { to: boyan.id });
    expect(acts[0]).toMatchObject({
      action: 'member_opened',
      by: { id: iva.id, name: 'Ива Примерова' },
      to: boyan.id,
      ...OPENING,
    });
  });

  it.each(['', '   ', 'помощ', `помощ${' '.repeat(20)}`])(
    'shows nothing for the reason "%s"',
    async (reason) => {
      const { open, record, iva, boyan } = await team();
      await expect(open(iva, boyan.id, { ...OPENING, reason })).rejects.toThrow();
      const { acts } = await record(iva, { by: iva.id });
      expect(acts).toEqual([]);
    },
  );

  it('shows nothing for a purpose that we do not have', async () => {
    const { open, iva, boyan } = await team();
    const purpose = 'curiosity' as OpeningPurpose;
    await expect(open(iva, boyan.id, { ...OPENING, purpose })).rejects.toThrow();
  });

  it('shows nothing if it cannot be written down', async () => {
    const { open, iva, boyan, database } = await team();
    await database.admin.query('REVOKE INSERT ON audit_log FROM rodnapamet_app');
    await database.admin.query(
      'REVOKE INSERT (id, member_id, action, purpose, reason, subject_type, subject_id) ON audit_log FROM rodnapamet_app',
    );
    await expect(open(iva, boyan.id)).rejects.toThrow();
  });

  it('says so if there is no such account', async () => {
    const { open, iva } = await team();
    await expect(open(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the record', () => {
  it('shows what happened to an account, and names nobody but our team', async () => {
    const { record, change, takeBack, iva, boyan } = await team();
    await change(boyan.session, { phone: NUMBER });
    await takeBack(BOYAN);
    const { acts, next } = await record(iva, { to: boyan.id });
    expect(acts.map(({ action, by }) => ({ action, by }))).toEqual([
      // The way back into the account also took away the telephone that was new.
      { action: 'contact_changed', by: null },
      { action: 'password_changed', by: null },
      { action: 'contact_changed', by: null },
    ]);
    expect(next).toBeNull();
  });

  it('knows a colleague also after their role has ended, and nobody else by name', async () => {
    const { record, ana, iva, boyan, tools, find } = await team();
    await find(iva, { by: 'id', id: boyan.id });
    await dismiss(
      await ana.now(),
      { memberId: iva.id, role: 'moderator', settlement: null },
      tools,
    );
    const { acts } = await record(ana, { by: iva.id });
    expect(acts[0]?.by).toEqual({ id: iva.id, name: 'Ива Примерова' });
  });

  it('leaves out the work of the system', async () => {
    const { record, iva } = await team();
    const { acts } = await record(iva);
    expect(acts.map(({ action }) => action)).not.toContain('system.work');
  });

  it('goes on from where the answer before ended', async () => {
    const { record, iva, boyan, database } = await team();
    await database.admin.query(
      `INSERT INTO audit_log (id, created_at, member_id, action)
       SELECT gen_random_uuid(), now() - (each % 40) * interval '1 minute', $1, 'copy'
       FROM generate_series(1, 120) AS each`,
      [boyan.id],
    );
    const seen = new Set<string>();
    const sizes: number[] = [];
    let after: string | undefined;
    do {
      const { acts, next } = await record(iva, { by: boyan.id, ...(after && { after }) });
      sizes.push(acts.length);
      for (const { id } of acts) seen.add(id);
      after = next ?? undefined;
    } while (after);
    expect(sizes).toEqual([50, 50, 20]);
    expect(seen.size).toBe(120);
  });
});

describe('the console', () => {
  it('is only for our team', async () => {
    const { find, open, record, ana, iva, boyan, tools } = await team();
    await expect(find(boyan, { by: 'id', id: ana.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(open(boyan, ana.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(record(boyan)).rejects.toMatchObject(FORBIDDEN);

    const moderator = { memberId: iva.id, role: 'moderator', settlement: null } as const;
    await dismiss(await ana.now(), moderator, tools);
    await expect(open(iva, boyan.id)).rejects.toMatchObject(FORBIDDEN);
    const { acts } = await record(ana);
    expect(acts.filter(({ action }) => action.startsWith('member_'))).toEqual([]);
  });
});
