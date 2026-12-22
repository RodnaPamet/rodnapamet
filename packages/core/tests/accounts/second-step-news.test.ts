import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { renewRecoveryCodes } from '../../src/accounts/index.ts';
import { tellOfSecondStep } from '../../src/accounts/letters.ts';
import { NOTICES } from '../../src/accounts/notices.ts';
import { textOfSecondStep } from '../../src/accounts/texts.ts';
import { accounts, NUMBER, SITE } from './tools.ts';

const { account, phone } = bg;
const TEAM = 'team@example.org';

describe('the news of the second step', () => {
  it('goes to the address, with the way to a new password', async () => {
    const { join, addApp, notices, post, sms } = await accounts();
    await addApp(await join());
    await notices();
    const letter = post.letters.at(-1);

    expect(letter).toMatchObject({ replyTo: TEAM, subject: account.appAdded.subject });
    expect(letter?.text).toContain(`до 7 дни избери нова тайна дума тук:\n${SITE}/zabravena`);
    expect(letter?.text).not.toMatch(/[{}]/u);
    expect(sms.messages).toEqual([]);
  });

  it('goes to the telephone where there is no address', async () => {
    const { enterByPhone, addApp, signedIn, notices, tools } = await accounts();
    const session = await enterByPhone();
    await addApp(session);
    await renewRecoveryCodes(await signedIn(session), tools);

    expect(await notices()).toEqual({
      letters: [],
      messages: [phone.appAdded, phone.codesRenewed].map((text) => ({
        to: NUMBER,
        text: text.replace('{team}', TEAM),
      })),
    });
  });

  it('goes out once', async () => {
    const { join, enterByPhone, addApp, notices, database, post, sms, tools } = await accounts();
    await addApp(await join());
    await addApp(await enterByPhone());
    await notices();
    const sent = [post.letters.length, sms.messages.length];
    const { rows } = await database.admin.query<{ id: string }>('SELECT id FROM account_notice');
    for (const id of [...rows.map((row) => row.id), randomUUID()]) {
      await tellOfSecondStep(id, tools);
      await textOfSecondStep(id, tools);
    }

    expect([post.letters.length, sms.messages.length]).toEqual(sent);
  });

  it('has words for everything of which members hear', () => {
    for (const name of Object.values(NOTICES)) {
      expect(account[name].text).toContain('{forgotten}');
      expect(phone[name]).toContain('{team}');
    }
  });
});
