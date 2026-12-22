import { randomUUID } from 'node:crypto';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { emit, type ViewerTransaction } from '../src/index.ts';
import { newMember, testDatabase } from './setup/database.ts';

const message = () => ({
  id: randomUUID(),
  name: 'Ана',
  email: 'ana@example.org',
  text: 'Здравейте!',
  language: 'bg' as const,
});
const write = (data: ReturnType<typeof message>) => (tx: ViewerTransaction) =>
  tx.contactMessage.createMany({ data, skipDuplicates: true });

describe('a message to us', () => {
  it('can be written by everyone, and belongs to the member who wrote it', async () => {
    const db = await testDatabase();
    const ana = newMember();
    await db.withViewer(VISITOR, write(message()));
    await db.withViewer(ana, write(message()));
    const { rows } = await db.admin.query('SELECT member_id FROM contact_message ORDER BY id');
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([{ member_id: null }, { member_id: ana.id }]) as unknown,
    );
  });

  it('counts once when it is sent twice, and the second one changes nothing', async () => {
    const db = await testDatabase();
    const first = message();
    expect((await db.withViewer(VISITOR, write(first))).count).toBe(1);
    expect((await db.withViewer(VISITOR, write({ ...first, text: 'Друго' }))).count).toBe(0);
    const { rows } = await db.admin.query('SELECT text FROM contact_message');
    expect(rows).toEqual([{ text: first.text }]);
  });

  it('cannot be written in the name of a member', async () => {
    const db = await testDatabase();
    const { id: memberId } = newMember();
    await expect(
      db.withViewer(VISITOR, (tx) =>
        tx.contactMessage.createMany({ data: { ...message(), memberId } }),
      ),
    ).rejects.toThrow(/permission denied|row-level security/u);
  });

  it('is delivered by the system, which cannot rewrite it', async () => {
    const db = await testDatabase();
    await db.withViewer(VISITOR, write(message()));
    const stamped = await db.withSystem('Deliver', (tx) =>
      tx.contactMessage.updateMany({ data: { handedOverAt: new Date() } }),
    );
    expect(stamped.count).toBe(1);
    await expect(
      db.withSystem('Rewrite', (tx) => tx.contactMessage.updateMany({ data: { text: 'other' } })),
    ).rejects.toThrow(/permission denied/u);
  });
});

describe('an event of a visitor', () => {
  it('says that a message was sent, and nothing else', async () => {
    const db = await testDatabase();
    const sent = { name: 'contact_message.sent', about: randomUUID() } as const;
    await db.withViewer(VISITOR, (tx) => emit(tx, sent));
    await expect(
      db.withViewer(VISITOR, (tx) => emit(tx, { ...sent, name: 'village.renamed' })),
    ).rejects.toThrow(/row-level security/u);
    const { rows } = await db.admin.query('SELECT name, member_id FROM outbox');
    expect(rows).toEqual([{ name: 'contact_message.sent', member_id: null }]);
  });
});
