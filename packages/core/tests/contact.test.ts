import { randomUUID } from 'node:crypto';
import type { ContactMessage } from '@rodnapamet/contracts';
import { newMember, testDatabase } from '@rodnapamet/db/testing';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { acknowledge, handOver, receiveContactMessage } from '../src/contact.ts';
import { memoryPost, testClock } from '../src/testing/index.ts';

const TEAM = 'team@example.org';
const HOUR = 3_600_000;

const message = (changes: Partial<ContactMessage> = {}): ContactMessage => ({
  id: randomUUID(),
  name: 'Ана Примерова',
  email: 'ana@example.org',
  text: 'Здравейте!\n\nИскам да помогна с {email}.',
  language: 'bg',
  ...changes,
});

/** Everything that the use cases need, and one message that has been written. */
async function desk(written = message(), unknownAddresses: readonly string[] = []) {
  const database = await testDatabase();
  const post = memoryPost(unknownAddresses);
  await receiveContactMessage(database, VISITOR, written);
  const events = async () => {
    const { rows } = await database.admin.query<{ name: string; aggregate_id: string }>(
      'SELECT name, aggregate_id FROM outbox ORDER BY position',
    );
    return rows;
  };
  return { database, post, clock: testClock(), teamMailbox: TEAM, written, events };
}

describe('a message from the form', () => {
  it('is kept, and the worker hears of it', async () => {
    const { database, written, events } = await desk();
    const { rows } = await database.admin.query(
      'SELECT id, name, email, text, language, member_id, handed_over_at FROM contact_message',
    );
    expect(rows).toEqual([{ ...written, member_id: null, handed_over_at: null }]);
    expect(await events()).toEqual([{ name: 'contact_message.sent', aggregate_id: written.id }]);
  });

  it('of a member belongs to that member', async () => {
    const { database } = await desk();
    const ana = newMember();
    const { id } = message();
    await receiveContactMessage(database, ana, message({ id }));
    const { rows } = await database.admin.query(
      'SELECT member_id FROM contact_message WHERE id = $1',
      [id],
    );
    expect(rows).toEqual([{ member_id: ana.id }]);
  });

  it('counts once when it is sent again', async () => {
    const { database, written, events } = await desk();
    await receiveContactMessage(database, VISITOR, { ...written, text: 'Друго' });
    expect(await events()).toHaveLength(1);
  });
});

describe('handing over', () => {
  it('sends the message to the team, whose answer goes to the writer', async () => {
    const { written, post, events, ...rest } = await desk();
    await handOver(written.id, { ...rest, post });

    expect(post.letters).toEqual([
      expect.objectContaining({
        id: `${written.id}.team`,
        to: TEAM,
        replyTo: written.email,
        subject: 'Съобщение от Ана Примерова',
      }),
    ]);
    expect(post.letters[0]?.text).toContain('Име: Ана Примерова\nАдрес: ana@example.org\n');
    expect(post.letters[0]?.text).toContain(`\n\n${written.text}\n`);
    expect(await events()).toContainEqual({
      name: 'contact_message.handed_over',
      aggregate_id: written.id,
    });
  });

  it('happens once, and not for a message that is gone', async () => {
    const { written, ...rest } = await desk();
    await handOver(written.id, rest);
    await handOver(written.id, rest);
    await handOver(randomUUID(), rest);
    expect(rest.post.letters).toHaveLength(1);
  });

  it('is announced once when two workers do it at the same moment', async () => {
    const { written, events, ...rest } = await desk();
    await Promise.all([handOver(written.id, rest), handOver(written.id, rest)]);
    expect(await events()).toHaveLength(2);
  });

  it('fails when the team has no such mailbox, and is tried again later', async () => {
    const { written, events, ...rest } = await desk(message(), [TEAM]);
    await expect(handOver(written.id, rest)).rejects.toThrow('mailbox of the team');
    expect(await events()).toHaveLength(1);
    const post = memoryPost();
    await handOver(written.id, { ...rest, post });
    expect(post.letters).toHaveLength(1);
  });
});

describe('acknowledging', () => {
  it.each([
    ['bg', 'Съобщението ти пристигна'],
    ['en', 'Your message has arrived'],
  ] as const)('writes in the language of the page: %s', async (language, subject) => {
    const { written, ...rest } = await desk(message({ language }));
    await acknowledge(written.id, rest);
    const [letter] = rest.post.letters;
    expect(letter).toMatchObject({ to: written.email, replyTo: TEAM, subject });
    // Whoever gives the address of somebody else must not be able to write to them through us.
    expect(letter?.text).not.toMatch(/Ана|помогна/u);
  });

  it('happens once, and not for a message that is gone', async () => {
    const { written, ...rest } = await desk();
    await acknowledge(written.id, rest);
    rest.clock.advance(25 * HOUR);
    await acknowledge(written.id, rest);
    await acknowledge(randomUUID(), rest);
    expect(rest.post.letters).toHaveLength(1);
  });

  it('sends an address one letter a day', async () => {
    const { written, ...rest } = await desk();
    const second = message();
    const third = message();
    for (const next of [second, third]) await receiveContactMessage(rest.database, VISITOR, next);

    await acknowledge(written.id, rest);
    rest.clock.advance(23 * HOUR);
    await acknowledge(second.id, rest);
    expect(rest.post.letters).toHaveLength(1);
    rest.clock.advance(25 * HOUR);
    await acknowledge(third.id, rest);
    expect(rest.post.letters.map(({ id }) => id)).toEqual([
      `${written.id}.sender`,
      `${third.id}.sender`,
    ]);
  });

  it('is done when the address does not exist', async () => {
    const { written, ...rest } = await desk(message(), ['ana@example.org']);
    await acknowledge(written.id, rest);
    const { rows } = await rest.database.admin.query('SELECT acknowledged_at FROM contact_message');
    expect(rows).toEqual([{ acknowledged_at: rest.clock.now() }]);
  });
});
