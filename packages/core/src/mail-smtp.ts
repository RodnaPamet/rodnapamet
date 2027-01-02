import { createTransport } from 'nodemailer';
import { checkedLetter, type Post } from './mail.ts';

export interface SmtpOptions {
  readonly host: string;
  readonly port: number;
  /**
   * "from the start" as on port 465, "after the greeting" as on port 587. "none" is only for a
   * server on the same computer.
   */
  readonly encryption: 'from the start' | 'after the greeting' | 'none';
  readonly user?: string | undefined;
  readonly password?: string | undefined;
  readonly from: Sender;
  /**
   * Where the answer to a letter goes that does not say it. Nobody reads what comes to the address
   * from which we send: its domain may only be there for sending.
   */
  readonly answersTo: string;
  /** The authority that signed the certificate of the server, if it is not one everybody knows. */
  readonly certificateAuthority?: string | undefined;
}

export interface Sender {
  readonly name: string;
  readonly address: string;
}

const SECOND = 1000;

/** Hands letters to a mail server. */
export function smtpPost({
  from,
  answersTo,
  user,
  password,
  encryption,
  ...options
}: SmtpOptions): Post {
  const transport = createTransport({
    host: options.host,
    port: options.port,
    secure: encryption === 'from the start',
    requireTLS: encryption === 'after the greeting',
    ignoreTLS: encryption === 'none',
    ...(user !== undefined && { auth: { user, pass: password ?? '' } }),
    ...(options.certificateAuthority !== undefined && {
      tls: { ca: options.certificateAuthority },
    }),
    connectionTimeout: 10 * SECOND,
    greetingTimeout: 10 * SECOND,
    socketTimeout: 30 * SECOND,
    // A letter never asks us to read a file or an address.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const domain = from.address.slice(from.address.lastIndexOf('@') + 1);

  return {
    send: async (letter) => {
      const { id, to, replyTo = answersTo, subject, text, unsubscribe } = checkedLetter(letter);
      try {
        await transport.sendMail({
          from,
          to: { name: '', address: to },
          replyTo: { name: '', address: replyTo },
          subject,
          text,
          messageId: `<${id}@${domain}>`,
          // Asks the other side not to answer with "I am on holiday".
          headers: {
            'Auto-Submitted': 'auto-generated',
            ...(unsubscribe !== undefined && {
              'List-Unsubscribe': `<${unsubscribe}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            }),
          },
        });
        return 'sent';
      } catch (error) {
        if (isUnknownAddress(error)) return 'refused';
        throw error;
      }
    },
  };
}

/**
 * Only the answers that say that the address itself is wrong (RFC 3463). A server that is full, or
 * that does not trust us today, says something else, and then the letter is tried again.
 */
function isUnknownAddress(error: unknown): boolean {
  return (
    error instanceof Error &&
    'command' in error &&
    error.command === 'RCPT TO' &&
    'response' in error &&
    /^5\d\d[ -]5\.1\.(?:1|2|3|10)\b/u.test(String(error.response))
  );
}
