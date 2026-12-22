import type { ContactMessage } from '@rodnapamet/contracts';
import { emit, type Database } from '@rodnapamet/db';
import type { Viewer } from '@rodnapamet/domain';
import bg from '../messages/bg.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import type { Clock } from './clock.ts';
import type { Post } from './mail.ts';

/** Our letters to people are in the language of the page they wrote on. The team reads Bulgarian. */
const LETTERS = { bg: bg.contact, en: en.contact };
const DAY = 86_400_000;

/** Keeps what somebody has written with the form. The worker sends the letters. */
export const receiveContactMessage = (
  database: Pick<Database, 'withViewer'>,
  viewer: Viewer,
  message: ContactMessage,
): Promise<void> =>
  database.withViewer(viewer, async (tx) => {
    const { count } = await tx.contactMessage.createMany({ data: message, skipDuplicates: true });
    if (count > 0) await emit(tx, { name: 'contact_message.sent', about: message.id });
  });

export interface Desk {
  readonly database: Pick<Database, 'withSystem'>;
  readonly post: Post;
  readonly clock: Clock;
  /** The mailbox that the team reads. */
  readonly teamMailbox: string;
}

/** Puts a message into the mailbox of the team, whose answer then goes to whoever wrote it. */
export async function handOver(id: string, desk: Desk): Promise<void> {
  const { database, post, clock, teamMailbox } = desk;
  const message = await database.withSystem('Read a message to hand it over', (tx) =>
    tx.contactMessage.findUnique({ where: { id, handedOverAt: null } }),
  );
  if (!message) return;

  const { name, email, text } = message;
  const { subject, text: letter } = LETTERS.bg.team;
  const result = await post.send({
    id: `${id}.team`,
    to: teamMailbox,
    replyTo: email,
    subject: fill(subject, { name }),
    text: fill(letter, { name, email, text }),
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');

  await database.withSystem('Note that the team has a message', async (tx) => {
    const { count } = await tx.contactMessage.updateMany({
      where: { id, handedOverAt: null },
      data: { handedOverAt: clock.now() },
    });
    if (count > 0) await emit(tx, { name: 'contact_message.handed_over', about: id });
  });
}

/**
 * Tells whoever wrote that the message has arrived. The address may belong to somebody else, so the
 * letter repeats nothing of the message, and an address gets only one such letter a day.
 */
export async function acknowledge(id: string, desk: Desk): Promise<void> {
  const { database, post, clock, teamMailbox } = desk;
  const now = clock.now();
  const message = await database.withSystem('Read a message to acknowledge it', async (tx) => {
    const found = await tx.contactMessage.findUnique({ where: { id, acknowledgedAt: null } });
    if (!found) return undefined;
    const since = new Date(now.getTime() - DAY);
    const letters = await tx.contactMessage.count({
      where: { email: found.email, acknowledgedAt: { gt: since } },
    });
    return { ...found, hadLetter: letters > 0 };
  });
  if (!message) return;

  if (!message.hadLetter) {
    // An address that does not exist gets no letter, and needs none.
    await post.send({
      id: `${id}.sender`,
      to: message.email,
      replyTo: teamMailbox,
      ...LETTERS[message.language].sender,
    });
  }
  await database.withSystem('Note that a message is acknowledged', (tx) =>
    tx.contactMessage.updateMany({ where: { id }, data: { acknowledgedAt: now } }),
  );
}

/** Puts words in their places in one pass, so that braces in what somebody wrote stay as they are. */
const fill = (template: string, words: Readonly<Record<string, string>>) =>
  template.replaceAll(/\{(\w+)\}/gu, (place, name: string) => words[name] ?? place);
