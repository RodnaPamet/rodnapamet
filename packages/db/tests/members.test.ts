import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { holdMember } from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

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

describe('deleting a member', () => {
  const left = async (planted: string) => {
    const db = await testDatabase();
    const member = newMember();
    await PLANTERS[planted]?.(db, member);
    const { count } = await db.withSystem('Test', (tx) =>
      tx.member.deleteMany({ where: { id: member.id } }),
    );
    const { rows } = await db.admin.query(`SELECT FROM ${planted}`);
    return { deleted: count, left: rows.length };
  };

  it.each(['session', 'password', 'passkey', 'account_notice'])(
    'takes their %s with them',
    async (table) => {
      expect(await left(table)).toEqual({ deleted: 1, left: 0 });
    },
  );

  it('is impossible once they have a profile, whatever our code asks for', async () => {
    expect(await left('profile')).toEqual({ deleted: 0, left: 1 });
  });
});
