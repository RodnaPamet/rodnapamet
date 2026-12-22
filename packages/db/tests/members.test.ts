import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { holdMember } from '../src/index.ts';
import { testDatabase } from './setup/database.ts';

const NUMBER = '+359881234567';

async function oneMember() {
  const db = await testDatabase();
  const id = randomUUID();
  const provedAt = new Date('2026-09-01T08:30:00.123Z');
  const contacts = { email: 'ana@example.org', phone: NUMBER, phoneProvedAt: provedAt };
  await db.withSystem('Prepare a test', (tx) =>
    tx.member.createMany({ data: { id, createdAt: new Date(), language: 'bg', ...contacts } }),
  );
  return { db, member: { id, ...contacts } };
}

describe('holding a member', () => {
  it('finds them by id, by address and by telephone', async () => {
    const { db, member } = await oneMember();
    const { id, email, phone } = member;
    await db.withSystem('Test', async (tx) => {
      for (const who of [{ id }, { email }, { phone }]) {
        expect(await holdMember(tx, who)).toEqual(member);
      }
      expect(await holdMember(tx, { email: 'boris@example.org' })).toBeUndefined();
    });
  });

  it('makes others wait, who then find what is left', async () => {
    const { db, member } = await oneMember();
    const { id } = member;
    const order: string[] = [];
    const later: Promise<unknown>[] = [];
    await db.withSystem('Test', async (tx) => {
      await holdMember(tx, { id });
      for (const who of [{ id }, { phone: NUMBER }]) {
        later.push(
          db.withSystem('Test', async (other) => {
            const held = await holdMember(other, who);
            order.push('another');
            return held;
          }),
        );
      }
      await tx.member.update({ where: { id }, data: { phone: null } });
      // Long enough for the others to come this far, if nothing held them.
      await new Promise((resolve) => setTimeout(resolve, 200));
      order.push('first');
    });

    expect(await Promise.all(later)).toEqual([{ ...member, phone: null }, undefined]);
    expect(order).toEqual(['first', 'another', 'another']);
  });
});
