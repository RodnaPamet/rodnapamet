import { randomUUID } from 'node:crypto';
import { CODE_MINUTES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { wishForCode } from '../../src/accounts/index.ts';
import { sendPhoneCode } from '../../src/accounts/texts.ts';
import { accounts, NUMBER } from './tools.ts';

const wish = (language: 'bg' | 'en' = 'bg') => ({ id: randomUUID(), phone: NUMBER, language });

describe('the text message with a code', () => {
  it.each([
    ['bg', /^Код за РоднаПамет: (\d{6})\. Важи 10 минути\. .+\n\n@site\.invalid #\1$/u],
    ['en', /^Your RodnaPamet code: (\d{6})\. It works for 10 minutes\. .+\n\n@site\.invalid #\1$/u],
  ] as const)('is in the language of the page: %s', async (language, text) => {
    const { sms, tools } = await accounts();
    const { id, ...rest } = wish(language);
    await wishForCode({ id, ...rest }, tools);
    await sendPhoneCode(id, tools);

    expect(sms.messages).toEqual([
      { id: `${id}.code`, to: NUMBER, text: expect.stringMatching(text) as string },
    ]);
  });

  it('names the site alone, so that a telephone offers the code there', async () => {
    const { sms, tools } = await accounts();
    const { id, ...rest } = wish();
    await wishForCode({ id, ...rest }, tools);
    await sendPhoneCode(id, { ...tools, siteUrl: 'http://localhost:3000' });

    expect(sms.messages[0]?.text).toMatch(/\n@localhost #\d{6}$/u);
  });

  it('is sent once', async () => {
    const { sms, tools } = await accounts();
    const { id, ...rest } = wish();
    await wishForCode({ id, ...rest }, tools);
    await sendPhoneCode(id, tools);
    await sendPhoneCode(id, tools);
    await sendPhoneCode(randomUUID(), tools);

    expect(sms.messages).toHaveLength(1);
  });

  it('is not sent any more when the code does not work any more', async () => {
    const { clock, sms, tools } = await accounts();
    const { id, ...rest } = wish();
    await wishForCode({ id, ...rest }, tools);
    clock.advance(CODE_MINUTES * 60_000);
    await sendPhoneCode(id, tools);

    expect(sms.messages).toHaveLength(0);
  });

  it('waits when it cannot be sent', async () => {
    const { sms, tools } = await accounts();
    const { id, ...rest } = wish();
    await wishForCode({ id, ...rest }, tools);
    const broken = { send: () => Promise.reject(new Error('No signal')) };
    await expect(sendPhoneCode(id, { ...tools, sms: broken })).rejects.toThrow('No signal');
    await sendPhoneCode(id, tools);

    expect(sms.messages).toHaveLength(1);
  });
});
