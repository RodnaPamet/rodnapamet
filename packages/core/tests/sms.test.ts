import { describe, expect, it } from 'vitest';
import { smsByLetter, type Sms, type TextMessage } from '../src/sms.ts';
import { memoryPost, memorySms } from '../src/testing/index.ts';

const message: TextMessage = {
  id: '0197-first-message',
  to: '+359881234567',
  text: 'Код за РоднаПамет: 012345.\n\n@site.invalid #012345',
};
const MAILBOX = 'texts@example.org';

describe.each<[string, () => { readonly sms: Sms; readonly sent: () => readonly unknown[] }]>([
  [
    'text messages in memory',
    () => {
      const sms = memorySms();
      return { sms, sent: () => sms.messages };
    },
  ],
  [
    'text messages as letters',
    () => {
      const post = memoryPost();
      const sent = () => post.letters.map(({ id, subject, text }) => ({ id, to: subject, text }));
      return { sms: smsByLetter(post, MAILBOX), sent };
    },
  ],
])('%s', (_, open) => {
  it('arrive as they were written', async () => {
    const { sms, sent } = open();

    expect(await sms.send(message)).toBe('sent');
    expect(sent()).toEqual([message]);
  });

  it('may be as long as two parts', async () => {
    const { sms } = open();

    expect(await sms.send({ ...message, text: 'я'.repeat(134) })).toBe('sent');
  });

  it.each([
    ['without an id', { id: '' }, 'needs an id'],
    ['to a number of one country', { to: '0881234567' }, 'exactly one number'],
    ['to two numbers', { to: '+359881234567,+359887654321' }, 'exactly one number'],
    ['without text', { text: ' ' }, '1 to 134 characters'],
    ['that are too long', { text: 'я'.repeat(135) }, '1 to 134 characters'],
  ])('are not sent %s', async (_name, wrong, problem) => {
    const { sms, sent } = open();

    await expect(sms.send({ ...message, ...wrong })).rejects.toThrow(problem);
    expect(sent()).toEqual([]);
  });
});

describe('text messages as letters', () => {
  it('all go to one mailbox', async () => {
    const post = memoryPost();
    await smsByLetter(post, MAILBOX).send(message);

    expect(post.letters.map(({ to }) => to)).toEqual([MAILBOX]);
  });

  it('fail where nobody has named a mailbox', async () => {
    await expect(smsByLetter(memoryPost(), undefined).send(message)).rejects.toThrow(
      'Nobody sends',
    );
  });
});
