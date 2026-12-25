import { randomUUID } from 'node:crypto';
import { VISITOR, type Member, type Viewer } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import type { SystemTransaction, ViewerTransaction } from '../src/index.ts';
import { newMember, testDatabase } from './setup/database.ts';

const TOMORROW = new Date(Date.now() + 86_400_000);

const addKey = (member: Member, key: string) => (tx: ViewerTransaction) =>
  tx.idempotencyKey.create({
    data: { memberId: member.id, key, requestHash: 'x', expiresAt: TOMORROW },
  });
const readKeys = async (tx: ViewerTransaction) => {
  const rows = await tx.idempotencyKey.findMany({ take: 10 });
  return rows.map(({ key }) => key);
};

describe('withViewer', () => {
  it('shows members their own rows and nobody else’s', async () => {
    const db = await testDatabase();
    const [ana, boris] = [newMember(), newMember()];
    await db.withViewer(ana, addKey(ana, 'ana-1'));
    await db.withViewer(boris, addKey(boris, 'boris-1'));
    expect(await db.withViewer(ana, readKeys)).toEqual(['ana-1']);
    expect(await db.withViewer(boris, readKeys)).toEqual(['boris-1']);
    expect(await db.withViewer(VISITOR, readKeys)).toEqual([]);
  });

  it('refuses a row in someone else’s name', async () => {
    const db = await testDatabase();
    const [ana, boris] = [newMember(), newMember()];
    await expect(db.withViewer(ana, addKey(boris, 'forged'))).rejects.toThrow(
      /row-level security/u,
    );
    await expect(db.withViewer(VISITOR, addKey(boris, 'forged'))).rejects.toThrow(
      /row-level security/u,
    );
  });

  it('does not leave the previous viewer on a connection that is used again', async () => {
    const db = await testDatabase({ maxConnections: 1 });
    const ana = newMember();
    await db.withViewer(ana, addKey(ana, 'ana-1'));
    expect(await db.withViewer(VISITOR, readKeys)).toEqual([]);
    const failing = db.withViewer(ana, () => Promise.reject(new Error('broken')));
    await expect(failing).rejects.toThrow('broken');
    expect(await db.withViewer(VISITOR, readKeys)).toEqual([]);
  });

  it('keeps people apart who are served at the same moment', async () => {
    const db = await testDatabase({ maxConnections: 2 });
    const members = Array.from({ length: 12 }, newMember);
    await Promise.all(members.map((member) => db.withViewer(member, addKey(member, member.id))));
    const seen = await Promise.all(members.map((member) => db.withViewer(member, readKeys)));
    expect(seen).toEqual(members.map(({ id }) => [id]));
  });

  it('keeps nothing of work that fails', async () => {
    const db = await testDatabase();
    const ana = newMember();
    const failing = db.withViewer(ana, async (tx) => {
      await addKey(ana, 'half')(tx);
      throw new Error('broken');
    });
    await expect(failing).rejects.toThrow('broken');
    expect(await db.withViewer(ana, readKeys)).toEqual([]);
  });

  it.each(['', ' ', 'admin', `${randomUUID()}'`])('refuses "%s" as a member id', async (id) => {
    const db = await testDatabase();
    const viewer: Viewer = { kind: 'member', id };
    expect(() => db.withViewer(viewer, readKeys)).toThrow('must be a UUID');
  });
});

describe('withSystem', () => {
  it('writes the reason down, also when the work fails', async () => {
    const db = await testDatabase();
    await db.withSystem('Deliver waiting events', () => Promise.resolve());
    const failing = db.withSystem('Clean up', () => Promise.reject(new Error('broken')));
    await expect(failing).rejects.toThrow('broken');
    const { rows } = await db.admin.query('SELECT action, reason, member_id FROM audit_log');
    expect(rows).toEqual([
      { action: 'system.work', reason: 'Deliver waiting events', member_id: null },
      { action: 'system.work', reason: 'Clean up', member_id: null },
    ]);
  });

  it('refuses work without a reason', async () => {
    const db = await testDatabase();
    await expect(db.withSystem(' ', () => Promise.resolve())).rejects.toThrow('needs a reason');
  });

  it('undoes work that takes longer than it may', async () => {
    const db = await testDatabase();
    const slow = async (tx: SystemTransaction) => {
      await tx.auditEntry.create({ data: { action: 'test.slow', reason: 'A test' } });
      await new Promise((resolve) => setTimeout(resolve, 100));
    };
    await expect(db.withSystem('Too slow', slow, { milliseconds: 50 })).rejects.toThrow('expired');
    await db.withSystem('In time', slow);
    const kept = db.admin.query("SELECT FROM audit_log WHERE action = 'test.slow'");
    expect((await kept).rowCount).toBe(1);
  });

  it('sees events of all members, delivers them, and cannot change what they say', async () => {
    const db = await testDatabase();
    const ana = newMember();
    const event = { aggregateType: 'test', aggregateId: randomUUID(), name: 'test.happened' };
    await db.withViewer(ana, (tx) =>
      tx.outboxEvent.createMany({ data: { ...event, memberId: ana.id } }),
    );
    const delivered = await db.withSystem('Deliver', async (tx) => {
      const waiting = await tx.outboxEvent.findMany({ where: { deliveredAt: null }, take: 10 });
      return tx.outboxEvent.updateMany({
        where: { id: { in: waiting.map(({ id }) => id) } },
        data: { deliveredAt: new Date() },
      });
    });
    expect(delivered.count).toBe(1);
    await expect(
      db.withSystem('Rewrite', (tx) => tx.outboxEvent.updateMany({ data: { name: 'other' } })),
    ).rejects.toThrow(/permission denied/u);
  });
});
