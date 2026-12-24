import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { appoint } from '../../src/staff.ts';
import { BROWSER, DAY, NUMBER, OTHER_PASSWORD } from '../accounts/tools.ts';
import { BOYAN, team } from './tools.ts';

const NEW_EMAIL = 'boyan.new@example.org';
const WEEK = 7 * DAY;
const FORBIDDEN = { code: 'forbidden' };
const NOT_NOW = { code: 'conflict' };
const NEVER = { code: 'not_found' };

describe('giving a lost account back', () => {
  it('takes two of our team and a week, and all of them see how far it is', async () => {
    const { recovery, lost, ana, iva, boyan, clock, database } = await team();
    const id = await recovery.open(iva, boyan.id);
    const opened = {
      at: '2027-03-01T08:01:00.000Z',
      by: { id: iva.id, name: 'Ива Примерова' },
      check: 'old_contact',
    };
    const asked = {
      id,
      member: boyan.id,
      isYours: false,
      state: 'asked',
      until: null,
      opened,
      isOpenedByYou: false,
      objectedAt: null,
      approved: null,
      ended: null,
    };
    expect(await lost(ana)).toEqual({ recoveries: [asked], next: null });

    clock.advance(DAY);
    await recovery.approve(ana, id);
    const approved = {
      at: '2027-03-02T08:01:00.000Z',
      by: { id: ana.id, name: 'Ана Примерова' },
      check: 'knows_account',
    };
    const waiting = {
      ...asked,
      state: 'waiting',
      until: '2027-03-09T08:01:00.000Z',
      isOpenedByYou: true,
      approved,
    };
    expect(await lost(iva)).toEqual({ recoveries: [waiting], next: null });
    await expect(recovery.finish(iva, id)).rejects.toMatchObject(NOT_NOW);

    clock.advance(WEEK);
    const [ready] = (await lost(iva)).recoveries;
    expect(ready).toMatchObject({ state: 'ready', until: '2027-04-01T08:01:00.000Z' });
    await recovery.finish(iva, id);
    const { rows } = await database.admin.query('SELECT email FROM member WHERE id = $1', [
      boyan.id,
    ]);
    expect(rows).toEqual([{ email: NEW_EMAIL }]);
    expect(await lost(iva)).toEqual({ recoveries: [], next: null });
    const ended = { at: '2027-03-09T08:01:00.000Z', by: opened.by };
    expect(await lost(ana, { ended: 'yes' })).toEqual({
      recoveries: [{ ...asked, state: 'finished', approved, ended }],
      next: null,
    });
  });

  it('can be left, and then everything stays as it was', async () => {
    const { recovery, lost, iva, boyan, contacts } = await team();
    const before = await contacts(boyan.session);
    const id = await recovery.open(iva, boyan.id);
    await recovery.drop(iva, id);
    expect(await contacts(boyan.session)).toEqual(before);
    const [dropped] = (await lost(iva, { ended: 'yes' })).recoveries;
    expect(dropped).toMatchObject({
      state: 'dropped',
      approved: null,
      ended: { by: { id: iva.id } },
    });
    await expect(recovery.drop(iva, id)).rejects.toMatchObject(NEVER);
  });

  it('goes on after a no only when somebody agrees who has heard it', async () => {
    const { recovery, lost, ana, iva, boyan, database, clock } = await team();
    const id = await recovery.open(iva, boyan.id);
    await recovery.approve(ana, id);
    clock.advance(DAY);
    await database.admin.query('UPDATE account_recovery SET objected_at = $1', [clock.now()]);
    const refused = { state: 'refused', until: null, objectedAt: '2027-03-02T08:01:00.000Z' };
    expect((await lost(iva)).recoveries).toMatchObject([refused]);
    clock.advance(1);
    await expect(recovery.approve(ana, id)).rejects.toMatchObject(NOT_NOW);
    await recovery.approve(ana, id, true);
    expect((await lost(iva)).recoveries).toMatchObject([{ state: 'waiting' }]);
  });

  it('is written down with who did what, but not where the account shall go', async () => {
    const { recovery, record, ana, iva, boyan, clock } = await team();
    const id = await recovery.open(iva, boyan.id);
    await recovery.approve(ana, id);
    clock.advance(WEEK);
    await recovery.finish(iva, id);
    await recovery.drop(
      iva,
      await recovery.open(iva, boyan.id, { by: 'phone', phone: NUMBER, check: 'seen' }),
    );
    const { acts } = await record(ana, { to: boyan.id });
    expect(new Set(acts.map(({ action, by }) => `${action} ${String(by?.name)}`))).toEqual(
      new Set([
        'recovery_opened Ива Примерова',
        'recovery_approved Ана Примерова',
        'recovery_finished Ива Примерова',
        'recovery_dropped Ива Примерова',
      ]),
    );
    expect(JSON.stringify(acts)).not.toMatch(/@|\+359/u);
  });

  it('does not begin if it cannot be written down', async () => {
    const { recovery, lost, iva, boyan, database } = await team();
    await database.admin.query(
      `REVOKE INSERT, INSERT (id, member_id, action, purpose, reason, subject_type, subject_id)
       ON audit_log FROM rodnapamet_app`,
    );
    await expect(recovery.open(iva, boyan.id)).rejects.toThrow();
    expect((await lost(iva)).recoveries).toEqual([]);
  });
});

describe('who gives accounts back', () => {
  it('is only our team', async () => {
    const { recovery, lost, ana, iva, boyan } = await team();
    await expect(lost(boyan)).rejects.toMatchObject(FORBIDDEN);
    await expect(recovery.open(boyan, iva.id)).rejects.toMatchObject(FORBIDDEN);
    const id = await recovery.open(iva, ana.id);
    await expect(recovery.approve(boyan, id)).rejects.toMatchObject(FORBIDDEN);
    await expect(recovery.finish(boyan, id)).rejects.toMatchObject(FORBIDDEN);
    await expect(recovery.drop(boyan, id)).rejects.toMatchObject(FORBIDDEN);
  });

  it('is nobody for their own account, not even to leave it as it is', async () => {
    const { recovery, lost, ana, iva } = await team();
    await expect(recovery.open(iva, iva.id)).rejects.toMatchObject(FORBIDDEN);
    const id = await recovery.open(ana, iva.id);
    expect((await lost(iva)).recoveries).toMatchObject([{ isYours: true, isOpenedByYou: false }]);
    await expect(recovery.approve(iva, id)).rejects.toMatchObject(FORBIDDEN);
    await expect(recovery.finish(iva, id)).rejects.toMatchObject(FORBIDDEN);
    await expect(recovery.drop(iva, id)).rejects.toMatchObject(FORBIDDEN);
  });

  it('is somebody else than whoever began, for the second step', async () => {
    const { recovery, iva, boyan } = await team();
    const id = await recovery.open(iva, boyan.id);
    await expect(recovery.approve(iva, id)).rejects.toMatchObject(FORBIDDEN);
  });

  it('is nobody for an account or a recovery that is not there', async () => {
    const { recovery, iva } = await team();
    const nobody = randomUUID();
    await expect(recovery.open(iva, nobody)).rejects.toMatchObject(NEVER);
    await expect(recovery.approve(iva, nobody)).rejects.toMatchObject(NEVER);
    await expect(recovery.finish(iva, nobody)).rejects.toMatchObject(NEVER);
    await expect(recovery.drop(iva, nobody)).rejects.toMatchObject(NEVER);
  });
});

it('gives nobody their place in our team back, even with a new app', async () => {
  const { recovery, lost, ana, iva, boyan, clock, tools, ...all } = await team();
  await all.addApp(boyan.session);
  const moderator = { memberId: boyan.id, role: 'moderator', settlement: null } as const;
  await appoint(await ana.now(), moderator, tools);
  const id = await recovery.open(iva, ana.id);
  await recovery.approve(boyan, id);
  clock.advance(WEEK);
  await recovery.finish(iva, id);

  await all.takeBack(NEW_EMAIL);
  const session = await all.enter(BROWSER, OTHER_PASSWORD, NEW_EMAIL);
  const back = { ...ana, now: () => all.signedIn(session) };
  await expect(lost(back)).rejects.toMatchObject(FORBIDDEN);
  await all.addApp(session);
  await expect(lost(back)).rejects.toMatchObject(FORBIDDEN);
  // Somebody whom nobody has recovered goes on as before.
  expect((await lost(iva)).recoveries).toEqual([]);
});

describe('where an account shall go', () => {
  it('is shown to whoever opens the account with a reason, as long as it goes on', async () => {
    const { recovery, open, iva, boyan } = await team();
    expect((await open(iva, boyan.id)).recovery).toBeNull();
    const id = await recovery.open(iva, boyan.id);
    const opened = await open(iva, boyan.id);
    expect(opened).toMatchObject({ email: BOYAN, recovery: { id, email: NEW_EMAIL, phone: null } });
    await recovery.drop(iva, id);
    expect((await open(iva, boyan.id)).recovery).toBeNull();
  });

  it('is not in the list, which nobody needs a reason for', async () => {
    const { recovery, lost, iva, boyan } = await team();
    await recovery.open(iva, boyan.id);
    expect(JSON.stringify(await lost(iva))).not.toContain('@');
  });
});

describe('the list of lost accounts', () => {
  it('goes on from where the answer before ended, and keeps those that are over apart', async () => {
    const { recovery, lost, iva, boyan, database } = await team();
    const id = await recovery.open(iva, boyan.id);
    await database.admin.query(
      `INSERT INTO account_recovery
         (id, member_id, email, opened_at, opened_by, opened_check, dropped_at, dropped_by)
       SELECT gen_random_uuid(), $1, 'a@example.org', now() + each * interval '1 day', $2, 'seen',
         now() + each * interval '1 day', $2
       FROM generate_series(1, 120) AS each`,
      [boyan.id, iva.id],
    );
    expect((await lost(iva)).recoveries.map((one) => one.id)).toEqual([id]);

    const begun: string[] = [];
    let after: string | undefined;
    do {
      const { recoveries, next } = await lost(iva, { ended: 'yes', ...(after && { after }) });
      expect(recoveries.length).toBeLessThanOrEqual(50);
      begun.push(...recoveries.map(({ opened }) => opened.at));
      after = next ?? undefined;
    } while (after !== undefined);
    expect(new Set(begun).size).toBe(120);
    expect(begun).toEqual(begun.toSorted().toReversed());
  });

  it('names nobody who was never of our team', async () => {
    const { recovery, lost, iva, boyan, database } = await team();
    await recovery.open(iva, boyan.id);
    await database.admin.query('UPDATE account_recovery SET opened_by = $1', [randomUUID()]);
    const [one] = (await lost(iva)).recoveries;
    expect(one?.opened.by.name).toBeNull();
  });
});
