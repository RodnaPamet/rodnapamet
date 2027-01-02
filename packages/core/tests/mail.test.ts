import { describe, expect, it } from 'vitest';
import { smtpPost, type SmtpOptions } from '../src/mail-smtp.ts';
import type { Letter, Post } from '../src/mail.ts';
import { memoryPost } from '../src/testing/index.ts';
import { certificateFor, mailServer } from './setup/mail-server.ts';

const letter: Letter = {
  id: '0197-first-letter',
  to: 'reader@example.org',
  replyTo: 'writer@example.org',
  subject: 'Покана за родословното дърво на рода Примерови',
  text: 'Здравейте,\n\n. този ред започва с точка\n\nРодна Памет\n',
};
const from = { name: 'Родна Памет', address: 'letters@example.com' };
const local = {
  host: '127.0.0.1',
  encryption: 'none',
  from,
  answersTo: 'team@example.com',
} as const;

interface Opened {
  readonly post: Post;
  readonly received: () => readonly Letter[];
}

/** What a server says about an address that it does not have. */
const refusing = (text: string, responseCode = 550) =>
  Object.assign(new Error(text), { responseCode });

describe.each<[string, (unknownAddress?: string) => Promise<Opened>]>([
  [
    'post in memory',
    (unknownAddress = 'nobody@example.org') => {
      const post = memoryPost([unknownAddress]);
      return Promise.resolve({ post, received: () => post.letters });
    },
  ],
  [
    'post by SMTP',
    async (unknownAddress) => {
      const server = await mailServer({
        onRcptTo: ({ address }, _session, done) => {
          done(address === unknownAddress ? refusing('5.1.1 No such user') : null);
        },
      });
      return {
        post: smtpPost({ ...local, port: server.port }),
        received: () =>
          server.received.map(({ to, mail }) => ({
            id: /^<(.+)@example\.com>$/u.exec(mail.messageId ?? '')?.[1] ?? '',
            to: to.join(', '),
            ...(mail.replyTo && { replyTo: mail.replyTo.map(({ address }) => address).join(', ') }),
            subject: mail.subject ?? '',
            text: mail.text ?? '',
          })),
      };
    },
  ],
])('%s', (_, open) => {
  it('delivers a letter as it was written', async () => {
    const { post, received } = await open();

    expect(await post.send(letter)).toBe('sent');
    expect(received()).toEqual([letter]);
  });

  it('says when there is no such address, and delivers nothing', async () => {
    const { post, received } = await open(letter.to);

    expect(await post.send(letter)).toBe('refused');
    expect(received()).toEqual([]);
  });

  it.each<[string, Partial<Letter>]>([
    ['to nobody', { to: '' }],
    ['to two people', { to: 'one@example.org, two@example.org' }],
    ['to a name', { to: 'Иван Примеров <reader@example.org>' }],
    ['with a line break in the address', { to: 'reader@example.org\r\nBcc: other@example.org' }],
    ['whose answers go to two people', { replyTo: 'one@example.org, two@example.org' }],
    ['with a line break in the subject', { subject: 'Hello\r\nBcc: other@example.org' }],
    ['without a subject', { subject: '' }],
    ['without text', { text: ' \n' }],
    ['without an id', { id: '' }],
    ['with a line break in the id', { id: '0197-first\r\nBcc: other@example.org' }],
    ['whose end is written to a mailbox', { unsubscribe: 'mailto:end@example.org' }],
    ['whose end has two addresses', { unsubscribe: 'https://example.org/end>, <https://b.org/b' }],
    ['with a line break in its end', { unsubscribe: 'https://example.org/end\r\nBcc: a@b.org' }],
  ])('refuses a letter %s, without repeating it', async (_name, wrong) => {
    const { post, received } = await open();
    const failed = post.send({ ...letter, ...wrong });

    await expect(failed).rejects.toThrow(/letter|subject/u);
    await expect(failed).rejects.not.toThrow(/example|Примеров/u);
    expect(received()).toEqual([]);
  });
});

describe('post by SMTP', () => {
  const certificate = certificateFor('localhost');
  const encrypted: Omit<SmtpOptions, 'port'> = {
    ...local,
    host: 'localhost',
    encryption: 'after the greeting',
    certificateAuthority: certificate.cert,
  };

  it('writes who sent it and asks for no automatic answer', async () => {
    const server = await mailServer();
    await smtpPost({ ...local, port: server.port }).send(letter);

    const [arrived] = server.received;
    expect(arrived?.mail.from).toMatchObject(from);
    expect(arrived?.mail.headers).toContainEqual(
      expect.objectContaining({ key: 'auto-submitted', value: 'auto-generated' }),
    );
    expect(arrived?.mail.headers.map(({ key }) => key)).not.toContain('list-unsubscribe');
  });

  it('leads the answer to a letter to the team unless the letter names somebody else', async () => {
    const server = await mailServer();
    const post = smtpPost({ ...local, port: server.port });
    const { replyTo, ...short } = letter;
    await post.send(short);
    await post.send(letter);

    expect(server.received.map(({ mail }) => mail.replyTo?.map(({ address }) => address))).toEqual([
      [local.answersTo],
      [replyTo],
    ]);
  });

  it('says where one click ends the letters like this one', async () => {
    const server = await mailServer();
    const unsubscribe = 'https://site.invalid/api/v1/notifications/stop?token=ab_c-1';
    await smtpPost({ ...local, port: server.port }).send({ ...letter, unsubscribe });

    const lines = server.received[0]?.mail.headerLines.map(({ line }) =>
      line.replaceAll(/\s+/gu, ' '),
    );
    expect(lines).toContain(`List-Unsubscribe: <${unsubscribe}>`);
    expect(lines).toContain('List-Unsubscribe-Post: List-Unsubscribe=One-Click');
  });

  it.each(['from the start', 'after the greeting'] as const)('encrypts %s', async (encryption) => {
    const server = await mailServer({
      ...certificate,
      secure: encryption === 'from the start',
      authOptional: false,
      onAuth: ({ username, password }, _session, done) => {
        const isRight = username === 'site' && password === 'right';
        done(isRight ? null : new Error('no'), { user: 1 });
      },
    });
    const options = { ...encrypted, encryption, port: server.port };

    expect(await smtpPost({ ...options, user: 'site', password: 'right' }).send(letter)).toBe(
      'sent',
    );
    await expect(
      smtpPost({ ...options, user: 'site', password: 'wrong' }).send(letter),
    ).rejects.toThrow('Invalid login');
    await expect(smtpPost({ ...options, user: 'site' }).send(letter)).rejects.toThrow();
    expect(server.received).toHaveLength(1);
  });

  it('sends nothing to a server that does not encrypt', async () => {
    const server = await mailServer({ disabledCommands: ['STARTTLS'] });

    await expect(smtpPost({ ...encrypted, port: server.port }).send(letter)).rejects.toThrow('TLS');
    expect(server.received).toEqual([]);
  });

  it('sends nothing to a server that shows the certificate of another', async () => {
    const server = await mailServer(certificateFor('somebody-else.example'));

    await expect(smtpPost({ ...encrypted, port: server.port }).send(letter)).rejects.toThrow(
      'certificate',
    );
    expect(server.received).toEqual([]);
  });

  it.each([
    ['is busy', refusing('4.2.1 Try later', 450)],
    ['does not trust us', refusing('5.7.1 Not from you', 554)],
    ['gives no reason', refusing('No')],
  ])('tries again later when the server %s', async (_name, answer) => {
    const server = await mailServer({
      onRcptTo: (_address, _session, done) => {
        done(answer);
      },
    });

    await expect(smtpPost({ ...local, port: server.port }).send(letter)).rejects.toThrow(
      'recipients were rejected',
    );
  });

  it('does not blame the reader when the server refuses the sender', async () => {
    const server = await mailServer({
      onMailFrom: (_address, _session, done) => {
        done(refusing('5.1.1 No such sender'));
      },
    });

    await expect(smtpPost({ ...local, port: server.port }).send(letter)).rejects.toThrow(
      'No such sender',
    );
  });
});
