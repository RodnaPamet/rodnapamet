import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { copyOwn, leave, profileOf } from '../../src/accounts/index.ts';
import { appoint } from '../../src/staff.ts';
import { DAY, NUMBER } from '../accounts/tools.ts';
import { BOYAN, OPENING, REASONS, team } from './tools.ts';

const { account, phone, news } = bg;
const FORBIDDEN = { code: 'forbidden' };
const SHOWN = {
  since: '2027-03-01T08:01:00.000Z',
  until: '2027-03-31T08:01:00.000Z',
  ground: 'law',
  cause: 'report',
  explanation: REASONS.explanation,
};

describe('suspending an account', () => {
  it('takes away what a member may do, and leaves what is theirs', async () => {
    const { suspend, iva, boyan, tools, clock } = await team();
    await suspend(iva, boyan.id, { days: 3 });
    const shown = { suspension: { ...SHOWN, until: '2027-03-04T08:01:00.000Z' } };
    expect((await boyan.now()).standing.suspended).toBe(true);

    // They are still signed in, see why, take their data, and can go.
    expect(await profileOf(await boyan.now(), tools)).toMatchObject(shown);
    expect(await copyOwn(await boyan.now(), 'bg', tools)).toMatchObject({});
    await leave(await boyan.now(), { itemsStay: false }, tools);
    clock.advance(3 * DAY - 1);
    expect(await profileOf(await boyan.now(), tools)).toMatchObject(shown);
    clock.advance(1);
    expect(await profileOf(await boyan.now(), tools)).toMatchObject({ suspension: null });
    expect((await boyan.now()).standing.suspended).toBe(false);
  });

  it('is seen by our team', async () => {
    const { suspend, find, open, iva, boyan } = await team();
    await suspend(iva, boyan.id);
    expect(await find(iva, { by: 'id', id: boyan.id })).toMatchObject({ isSuspended: true });
    expect(await open(iva, boyan.id, OPENING)).toMatchObject({ suspension: SHOWN });
  });

  it('tells its member for how long, what for, and what they can do about it', async () => {
    const { suspend, notices, post, iva, boyan } = await team();
    await notices();
    await suspend(iva, boyan.id);
    expect(await notices()).toEqual({
      letters: [{ to: BOYAN, subject: account.suspended.subject }],
      messages: [],
    });
    const text = post.letters.at(-1)?.text ?? '';
    expect(text).toContain('Спряхме профила ти в РоднаПамет до 31 март 2027');
    expect(text).toContain(`${news.suspension.ground.law} ${news.suspension.cause.report}`);
    // What our team writes stays as it is, also what looks like a gap to be filled.
    expect(text).toContain(`\n\n${REASONS.explanation}\n\n`);
    expect(text).toContain('до шест месеца');
    expect(text.replace(REASONS.explanation, '')).not.toMatch(/[{}]/u);
  });

  it('lasts until our team ends it, if it has no end', async () => {
    const { suspend, lift, notices, open, change, iva, boyan, clock, database, sms } = await team();
    await change(boyan.session, { phone: NUMBER });
    await database.admin.query('UPDATE member SET email = NULL WHERE id = $1', [boyan.id]);
    await notices();
    await suspend(iva, boyan.id, { days: null, ground: 'rules', cause: 'team' });
    await notices();
    expect(sms.messages.at(-1)?.text).toBe(
      phone.suspended
        .replace('{until}', news.suspension.open)
        .replace('{team}', 'team@example.org'),
    );
    clock.advance(25 * DAY);
    expect(await open(iva, boyan.id)).toMatchObject({
      suspension: { until: null, ground: 'rules', cause: 'team' },
    });

    await lift(iva, boyan.id);
    expect(await open(iva, boyan.id)).toMatchObject({ suspension: null });
    expect((await boyan.now()).standing.suspended).toBe(false);
    expect((await notices()).messages).toEqual([
      { to: NUMBER, text: phone.suspensionLifted.replace('{team}', 'team@example.org') },
    ]);
  });

  it('is told only as long as it is true', async () => {
    const { suspend, lift, notices, iva, boyan } = await team();
    await notices();
    await suspend(iva, boyan.id);
    await lift(iva, boyan.id);
    expect((await notices()).letters).toEqual([
      { to: BOYAN, subject: account.suspensionLifted.subject },
    ]);
    await suspend(iva, boyan.id);
    await lift(iva, boyan.id);
    await suspend(iva, boyan.id);
    const { letters } = await notices();
    expect(new Set(letters.map(({ subject }) => subject))).toEqual(
      new Set([account.suspended.subject]),
    );
  });

  it('is written down, and what is written down holds no reasons', async () => {
    const { suspend, lift, record, iva, boyan } = await team();
    await suspend(iva, boyan.id);
    await lift(iva, boyan.id);
    const { acts } = await record(iva, { to: boyan.id });
    expect(acts.slice(0, 2)).toMatchObject([
      { action: 'suspension_lifted', by: { id: iva.id }, reason: null },
      { action: 'suspended', by: { id: iva.id }, reason: null },
    ]);
  });

  it('does not happen if it cannot be written down', async () => {
    const { suspend, iva, boyan, database } = await team();
    await database.admin.query(
      `REVOKE INSERT, INSERT (id, member_id, action, purpose, reason, subject_type, subject_id)
       ON audit_log FROM rodnapamet_app`,
    );
    await expect(suspend(iva, boyan.id)).rejects.toThrow();
    expect((await boyan.now()).standing.suspended).toBe(false);
  });
});

describe('who may suspend', () => {
  it('is our team, and of whom there is an account', async () => {
    const { suspend, lift, ana, iva, boyan } = await team();
    await expect(suspend(boyan, iva.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(lift(boyan, iva.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(suspend(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    await expect(suspend(ana, ana.id)).rejects.toMatchObject(FORBIDDEN);
  });

  it('is only an admin, if it is about somebody of our team', async () => {
    const { suspend, lift, find, ana, iva, boyan } = await team();
    await expect(suspend(iva, ana.id)).rejects.toMatchObject(FORBIDDEN);
    await suspend(ana, iva.id);
    // Whoever is suspended does nothing more for our team, and cannot open their own account again.
    await expect(find(iva, { by: 'id', id: boyan.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(suspend(iva, boyan.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(lift(iva, iva.id)).rejects.toMatchObject(FORBIDDEN);
    await lift(ana, iva.id);
    await suspend(iva, boyan.id);
  });

  it('does it once, and ends only what there is', async () => {
    const { suspend, lift, iva, boyan, clock } = await team();
    await expect(lift(iva, boyan.id)).rejects.toMatchObject({ code: 'not_found' });
    await suspend(iva, boyan.id, { days: 1 });
    await expect(suspend(iva, boyan.id)).rejects.toMatchObject({ code: 'conflict' });
    clock.advance(DAY);
    await expect(lift(iva, boyan.id)).rejects.toMatchObject({ code: 'not_found' });
    await suspend(iva, boyan.id);
  });

  it('is still somebody, when two admins suspend each other in the same moment', async () => {
    const { suspend, ana, iva, tools } = await team();
    await appoint(await ana.now(), { memberId: iva.id, role: 'admin', settlement: null }, tools);
    const ends = await Promise.allSettled([suspend(ana, iva.id), suspend(iva, ana.id)]);
    expect(ends.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    const both = await Promise.all([ana.now(), iva.now()]);
    expect(both.map(({ standing }) => standing.suspended).toSorted()).toEqual([false, true]);
  });
});
