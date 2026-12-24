import type { Post } from './mail.ts';

/** Sends text messages to telephones. */
export interface Sms {
  /**
   * Hands a message over. "refused" means that there is no such number, so trying again is of no use.
   * Anything else that goes wrong is thrown and may work later.
   */
  readonly send: (message: TextMessage) => Promise<'sent' | 'refused'>;
}

export interface TextMessage {
  /** Stays the same when the same message is tried again. */
  readonly id: string;
  /** As in +359881234567. */
  readonly to: string;
  readonly text: string;
}

/** Three parts in Cyrillic letters. Each part costs money, so only the ones with a link need them all. */
const LONGEST = 201;

export function checkedMessage(message: TextMessage): TextMessage {
  if (!/^[\w.-]{8,100}$/u.test(message.id)) throw new Error('A text message needs an id.');
  if (!/^\+[1-9]\d{6,14}$/u.test(message.to)) {
    throw new Error('A text message goes to exactly one number.');
  }
  if (message.text.trim() === '' || message.text.length > LONGEST) {
    throw new Error(`A text message has 1 to ${LONGEST} characters.`);
  }
  return message;
}

/**
 * Writes each text message as a letter to one mailbox, so that the site can be tried before we have a
 * company that sends them. Without a mailbox it fails, and "pnpm worker failures" shows what waits.
 */
export const smsByLetter = (post: Post, mailbox: string | undefined): Sms => ({
  send: async (message) => {
    const { id, to, text } = checkedMessage(message);
    if (mailbox === undefined) throw new Error('Nobody sends text messages for us yet.');
    return post.send({ id, to: mailbox, subject: to, text });
  },
});
