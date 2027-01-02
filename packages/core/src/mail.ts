import { isEmailAddress } from '@rodnapamet/domain';

/** Sends letters. */
export interface Post {
  /**
   * Hands a letter over. "refused" means that there is no such address, so trying again is of no
   * use. Anything else that goes wrong is thrown and may work later.
   */
  readonly send: (letter: Letter) => Promise<'sent' | 'refused'>;
}

export interface Letter {
  /** Stays the same when the same letter is tried again, so that a mailbox can tell. */
  readonly id: string;
  /** One address. A letter to two people would show each of them the address of the other. */
  readonly to: string;
  /** Where an answer goes. Without it answers go to the address from which we send. */
  readonly replyTo?: string;
  readonly subject: string;
  readonly text: string;
  /** Where a mail program says that its reader wants no more letters like this one (RFC 8058). */
  readonly unsubscribe?: string;
}

/** Refuses what could turn one letter into another. The messages do not repeat what was wrong. */
export function checkedLetter(letter: Letter): Letter {
  if (!/^[\w.-]{8,100}$/u.test(letter.id)) throw new Error('A letter needs an id.');
  if (!isEmailAddress(letter.to)) throw new Error('A letter goes to exactly one address.');
  if (letter.replyTo !== undefined && !isEmailAddress(letter.replyTo)) {
    throw new Error('The answer to a letter goes to exactly one address.');
  }
  if (!/^[^\p{Cc}]{1,200}$/u.test(letter.subject)) {
    throw new Error('A subject is one line of up to 200 characters.');
  }
  if (
    letter.unsubscribe !== undefined &&
    !/^https?:\/\/[\w.:-]+\/[\w/?=-]+$/u.test(letter.unsubscribe)
  ) {
    throw new Error('The end to letters like this one has an address of ours.');
  }
  if (letter.text.trim() === '') throw new Error('A letter without text is not sent.');
  return letter;
}
