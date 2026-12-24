import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import {
  agree,
  consentsOf,
  openSlip,
  recordConsents,
  takeBackByCode,
  takeBackByTelephone,
  takeBackOwn,
  type Heard,
} from '../../src/consent/index.ts';
import { sendSlip } from '../../src/consent/slip-message.ts';
import { makeAdmin } from '../../src/staff.ts';
import { accounts, count, EMAIL, HOUR, NUMBER, SITE } from '../accounts/tools.ts';

const NEWS = { purpose: 'news', textVersion: 1, language: 'bg' } as const;

/** Ana, who has an account, and what she can hear from somebody who has none. */
async function people() {
  const all = await accounts();
  const { tools, database, join, signedIn } = all;
  const session = await join();
  const { member: ana } = await signedIn(session);
  await database.admin.query(`INSERT INTO profile (member_id, name) VALUES ($1, 'Ана')`, [ana.id]);

  const says = (heard: Partial<Heard> = {}) => ({
    slipId: randomUUID(),
    language: 'bg' as const,
    way: 'spoken' as const,
    phone: null,
    consents: [about('recording')],
    ...heard,
  });
  const news = async () => {
    const id = randomUUID();
    await agree(ana, { id, ...NEWS }, tools);
    return id;
  };
  const rows = (table: Parameters<typeof count>[1]) => count(database, table);
  return { ...all, session, ana, says, news, rows };
}

const about = (purpose: 'recording' | 'photo') => ({
  id: randomUUID(),
  purpose,
  thingId: randomUUID(),
  textVersion: 1,
});

describe('a member', () => {
  it('agrees to news, and sees the words to which they have agreed', async () => {
    const { ana, tools, clock } = await people();
    const id = randomUUID();
    await agree(ana, { id, ...NEWS }, tools);
    expect(await consentsOf(ana, tools)).toEqual([
      {
        id,
        purpose: 'news',
        text: bg.consent.news[0],
        language: 'bg',
        way: 'tap',
        givenAt: clock.now().toISOString(),
      },
    ]);
  });

  it('agrees only once, however often they say so', async () => {
    const { ana, tools, news, rows } = await people();
    const first = await news();
    await agree(ana, { id: first, ...NEWS }, tools);
    await news();
    await agree(ana, { id: randomUUID(), ...NEWS, language: 'en' }, tools);
    expect(await consentsOf(ana, tools)).toMatchObject([{ id: first }]);
    expect(await rows('news_reader')).toBe(1);
  });

  it.each([0, 2])('cannot agree to text %i, which we do not ask', async (textVersion) => {
    const { ana, tools, rows } = await people();
    await expect(
      agree(ana, { id: randomUUID(), ...NEWS, textVersion }, tools),
    ).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.textVersion'] },
    });
    expect(await rows('consent')).toBe(0);
  });

  it('needs an address for the news', async () => {
    const { tools, enterByPhone, signedIn, rows } = await people();
    const { member } = await signedIn(await enterByPhone());
    await expect(agree(member, { id: randomUUID(), ...NEWS }, tools)).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(await rows('consent')).toBe(0);
  });

  it('cannot take the place of what somebody else has agreed to', async () => {
    const { ana, tools, news, join, signedIn } = await people();
    const id = await news();
    const { member: iva } = await signedIn(await join('iva@example.org'));
    await expect(agree(iva, { id, ...NEWS }, tools)).rejects.toMatchObject({ code: 'conflict' });
    expect(await consentsOf(iva, tools)).toEqual([]);
    expect(await consentsOf(ana, tools)).toMatchObject([{ id }]);
  });

  it('takes it back, and we forget that they read the news', async () => {
    const { ana, tools, news, rows } = await people();
    const id = await news();
    await takeBackOwn(ana, id, tools);
    expect(await consentsOf(ana, tools)).toEqual([]);
    expect(await rows('news_reader')).toBe(0);
    await takeBackOwn(ana, id, tools);
    expect(await rows('consent_withdrawal')).toBe(1);
  });

  it('is not brought back by a request that arrives late, but can agree again', async () => {
    const { ana, tools, news, clock } = await people();
    const id = await news();
    await takeBackOwn(ana, id, tools);
    await expect(agree(ana, { id, ...NEWS }, tools)).rejects.toMatchObject({ code: 'conflict' });
    expect(await consentsOf(ana, tools)).toEqual([]);
    clock.advance(HOUR);
    const again = await news();
    expect(await consentsOf(ana, tools)).toMatchObject([{ id: again }]);
  });

  it('cannot take back what somebody else has agreed to', async () => {
    const { ana, tools, news, join, signedIn } = await people();
    const id = await news();
    const { member: iva } = await signedIn(await join('iva@example.org'));
    for (const each of [id, randomUUID()]) {
      await expect(takeBackOwn(iva, each, tools)).rejects.toMatchObject({ code: 'not_found' });
    }
    expect(await consentsOf(ana, tools)).toHaveLength(1);
  });
});

describe('somebody without an account', () => {
  it('gets a code with which they see what they have agreed to', async () => {
    const { ana, tools, says, clock } = await people();
    const recording = about('recording');
    const photo = about('photo');
    const heard = says({ language: 'en', way: 'signed', consents: [recording, photo] });
    const code = await recordConsents(ana, heard, tools);
    expect(code).toMatch(/^\d{12}$/u);
    const slip = await openSlip(code, tools);
    const same = { language: 'en', way: 'signed', givenAt: clock.now().toISOString() };
    expect(slip.language).toBe('en');
    expect(slip.consents).toHaveLength(2);
    expect(slip.consents).toEqual(
      expect.arrayContaining([
        { id: recording.id, purpose: 'recording', text: en.consent.recording[0], ...same },
        { id: photo.id, purpose: 'photo', text: en.consent.photo[0], ...same },
      ]),
    );
  });

  it('leaves no trace of the code in the database', async () => {
    const { ana, tools, says, database } = await people();
    const code = await recordConsents(ana, says(), tools);
    const { rows } = await database.admin.query<{ text: string }>(
      `SELECT consent_slip::text || encode(code_hash, 'escape') AS text FROM consent_slip`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.text).not.toContain(code);
  });

  it('gets the same code when the request is sent twice', async () => {
    const { ana, tools, says, rows } = await people();
    const heard = says();
    const code = await recordConsents(ana, heard, tools);
    expect(await recordConsents(ana, heard, tools)).toBe(code);
    expect(await rows('consent')).toBe(1);
  });

  it('has a code that nobody but the one who heard them is told', async () => {
    const { ana, tools, says, join, signedIn } = await people();
    const heard = says();
    await recordConsents(ana, heard, tools);
    const { member: iva } = await signedIn(await join('iva@example.org'));
    await expect(recordConsents(iva, heard, tools)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('gets no slip when one of the consents belongs to somebody else', async () => {
    const { ana, tools, says, rows } = await people();
    const [taken, free] = [about('photo'), about('photo')];
    await recordConsents(ana, says({ consents: [taken] }), tools);
    await expect(
      recordConsents(ana, says({ consents: [free, taken] }), tools),
    ).rejects.toMatchObject({ code: 'conflict' });
    expect(await rows('consent_slip')).toBe(1);
    expect(await rows('consent')).toBe(1);
  });

  it('agrees only to words that we know', async () => {
    const { ana, tools, says, rows } = await people();
    const consents = [about('photo'), { ...about('recording'), textVersion: 2 }];
    await expect(recordConsents(ana, says({ consents }), tools)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.textVersion'] },
    });
    expect(await rows('consent_slip')).toBe(0);
  });

  it('takes back one of them with the code, however they type it', async () => {
    const { ana, tools, says } = await people();
    const [recording, photo] = [about('recording'), about('photo')];
    const code = await recordConsents(ana, says({ consents: [recording, photo] }), tools);
    const typed = ` ${code.slice(0, 4)} ${code.slice(4, 8)}-${code.slice(8)}`;
    await takeBackByCode({ code: typed, consent: recording.id }, tools);
    await takeBackByCode({ code: typed, consent: recording.id }, tools);
    expect((await openSlip(typed, tools)).consents).toMatchObject([{ id: photo.id }]);
  });

  it('can do so after our secret has changed', async () => {
    const { ana, tools, says } = await people();
    const heard = says();
    const code = await recordConsents(ana, heard, tools);
    const later = { ...tools, linkSecret: randomBytes(16).toString('hex') };
    const [consent] = (await openSlip(code, later)).consents;
    await takeBackByCode({ code, consent: consent?.id ?? '' }, later);
    expect((await openSlip(code, later)).consents).toEqual([]);
    // Only the code itself cannot be told again.
    await expect(recordConsents(ana, heard, later)).rejects.toThrow('LINK_SECRET has changed');
  });

  it('does not reach what belongs to another slip, or to a member', async () => {
    const { ana, tools, says, news, rows } = await people();
    const mine = await recordConsents(ana, says(), tools);
    const other = says();
    await recordConsents(ana, other, tools);
    for (const consent of [other.consents[0]?.id ?? '', await news(), randomUUID()]) {
      await expect(takeBackByCode({ code: mine, consent }, tools)).rejects.toMatchObject({
        code: 'not_found',
      });
    }
    expect(await rows('consent_withdrawal')).toBe(0);
  });

  it.each(['', '1234', '0000 0000 0000', 'abcd efgh ijkl'])(
    'gets nothing for "%s"',
    async (code) => {
      const { tools } = await people();
      await expect(openSlip(code, tools)).rejects.toMatchObject({ code: 'not_found' });
      await expect(takeBackByCode({ code, consent: randomUUID() }, tools)).rejects.toMatchObject({
        code: 'not_found',
      });
    },
  );
});

describe('the text message with the code', () => {
  it('goes once to whoever gave a telephone, which we then forget', async () => {
    const { ana, tools, says, sms, database } = await people();
    const heard = says({ phone: NUMBER });
    const code = await recordConsents(ana, heard, tools);
    await sendSlip(heard.slipId, tools);
    await sendSlip(heard.slipId, tools);
    const written = `${code.slice(0, 4)} ${code.slice(4, 8)} ${code.slice(8)}`;
    expect(sms.messages).toEqual([
      {
        id: `${heard.slipId}.slip`,
        to: NUMBER,
        text: `РоднаПамет записа твоето съгласие. Ако промениш решението си, оттегли го с кода ${written} на ${SITE}/ottegli-saglasie`,
      },
    ]);
    const { rows } = await database.admin.query(`SELECT phone FROM consent_slip`);
    expect(rows).toEqual([{ phone: null }]);
  });

  it('is in the language in which they agreed, and fits into three parts', async () => {
    const { ana, tools, says, sms } = await people();
    const site = { ...tools, siteUrl: 'https://www.rodnapamet.bg' };
    for (const language of ['bg', 'en'] as const) {
      const heard = says({ phone: NUMBER, language });
      await recordConsents(ana, heard, tools);
      await sendSlip(heard.slipId, site);
    }
    expect(sms.messages[1]?.text).toContain('take it back');
    expect(sms.messages[1]?.text).toContain('/en/withdraw-consent');
    for (const { text } of sms.messages) expect(text.length).toBeLessThanOrEqual(201);
  });

  it('is sent only when somebody asks for it', async () => {
    const { ana, tools, says, sms, database } = await people();
    const silent = says();
    await recordConsents(ana, silent, tools);
    const asked = says({ phone: NUMBER });
    await recordConsents(ana, asked, tools);
    await sendSlip(silent.slipId, tools);
    await sendSlip(randomUUID(), tools);
    expect(sms.messages).toEqual([]);
    const { rows } = await database.admin.query(
      `SELECT aggregate_id AS about FROM outbox WHERE name = 'consent_slip.made'`,
    );
    expect(rows).toEqual([{ about: asked.slipId }]);
  });

  it('is not sent with a code that would open nothing', async () => {
    const { ana, tools, says, sms } = await people();
    const heard = says({ phone: NUMBER });
    await recordConsents(ana, heard, tools);
    const later = { ...tools, linkSecret: randomBytes(16).toString('hex') };
    await expect(sendSlip(heard.slipId, later)).rejects.toThrow('LINK_SECRET has changed');
    expect(sms.messages).toEqual([]);
  });
});

describe('our team', () => {
  it('takes a consent back for somebody who calls', async () => {
    const { ana, tools, says, session, signedIn, addApp, database } = await people();
    const { member, session: here } = await signedIn(session);
    const heard = says();
    const code = await recordConsents(ana, heard, tools);
    const consent = heard.consents[0]?.id ?? '';
    const staff = { member, session: here };
    await expect(takeBackByTelephone(staff, consent, tools)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await addApp(session);
    await makeAdmin(EMAIL, tools);
    await expect(takeBackByTelephone(staff, randomUUID(), tools)).rejects.toMatchObject({
      code: 'not_found',
    });
    await takeBackByTelephone(staff, consent, tools);
    expect((await openSlip(code, tools)).consents).toEqual([]);
    const { rows } = await database.admin.query(
      `SELECT way, taken_by AS by FROM consent_withdrawal`,
    );
    expect(rows).toEqual([{ way: 'telephone', by: ana.id }]);
  });
});
