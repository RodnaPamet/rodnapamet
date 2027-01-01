import { randomUUID } from 'node:crypto';
import type { ReportKind } from '@rodnapamet/domain';
import { REPORT_KINDS, requestNumber } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { openReceipt } from '../../src/reports/index.ts';
import { acknowledgeReport, handOverReport } from '../../src/reports/letters.ts';
import { DAY, HOUR, NUMBER, SITE } from '../accounts/tools.ts';
import { PHOTO } from '../archive/tools.ts';
import { BOYAN } from '../console/tools.ts';
import { published, TEAM, VERA } from './tools.ts';

const NOT_FOUND = { code: 'not_found' };
const WATCHED = expect.arrayContaining(['watched']) as string[];
const { account, phone } = bg;

/** The key in the link of a letter. */
const keyIn = (text = '') => text.split(/[#\n]/u).find((part) => part.length === 64) ?? '';

describe('a report that a person in an item is alive', () => {
  it('hides the item at once, and one of us has to look at it', async () => {
    const { boyan, send, report, item, stateOf, hidden, iva, clock, events, acts } =
      await published();
    const sent = report();
    const before = await acts();
    expect(await send(sent)).toEqual({
      ...{ number: requestNumber(sent.id), isHidden: true },
      receipt: expect.stringMatching(/^[\w-]{64}$/u) as string,
    });
    expect(await stateOf(item)).toBe('hidden');
    expect((await hidden(iva)).items).toMatchObject([
      { id: item, hiddenAt: clock.now().toISOString(), reasons: WATCHED },
    ]);
    expect(await events()).toEqual([sent.id]);
    // Our record says that it has happened to a member, and not that one of us has done it.
    const reported = { action: 'item_reported', item: boyan.id, by: null };
    expect(await acts()).toEqual([...before, reported]);
  });

  it('makes every death in it doubtful again', async () => {
    const { send, report, iva, database, isConfirmed } = await published();
    await database.admin.query('UPDATE person_mention SET confirmed_by = $1', [iva.id]);
    await send(report({ kind: 'mistake' }));
    expect(await isConfirmed()).toEqual([true]);
    await send(report());
    expect(await isConfirmed()).toEqual([false]);
  });

  it('tells whoever has brought the item, and not who has reported it or what they wrote', async () => {
    const { send, report, staff, boyan, database, clock, item, take, publish, iva } =
      await published();
    const { notices, post, sms, change } = staff;
    await change(boyan.session, { phone: NUMBER });
    await notices();
    const sent = report();
    await send(sent);
    expect(await notices()).toEqual({
      letters: [{ to: BOYAN, subject: account.itemReported.subject }],
      messages: [],
    });
    const text = post.letters.at(-1)?.text ?? '';
    expect(text).toContain('Какво е: снимка\nКога го изпрати: 1 март 2027');
    expect(text).toContain(`\n${SITE}/prinos\n`);
    for (const said of ['Вера', VERA, 'леля', requestNumber(sent.id), PHOTO.title, '{']) {
      expect(text).not.toContain(said);
    }

    // Once we have published it again, somebody else can say so again.
    await take(iva, item);
    await publish(iva, item);
    clock.advance(HOUR);
    await database.admin.query('UPDATE member SET email = NULL WHERE id = $1', [boyan.id]);
    await notices();
    await send(report());
    await notices();
    expect(sms.messages.at(-1)?.text).toBe(phone.itemReported.replace('{team}', TEAM));
  });

  it('has nothing to tell once the report is gone', async () => {
    const { send, report, staff, database } = await published();
    await staff.notices();
    await send(report());
    await database.admin.query('DELETE FROM report');
    expect(await staff.notices()).toEqual({ letters: [], messages: [] });
  });
});

describe('any other report', () => {
  const others = REPORT_KINDS.filter((kind) => kind !== 'alive');

  it.each(others)('changes nothing until one of us has looked: "%s"', async (kind: ReportKind) => {
    const { send, report, item, stateOf, staff, events } = await published();
    await staff.notices();
    const sent = report({ kind });
    expect(await send(sent)).toMatchObject({ isHidden: false });
    expect(await stateOf(item)).toBe('published');
    expect(await staff.notices()).toEqual({ letters: [], messages: [] });
    expect(await events()).toEqual([sent.id]);
  });
});

describe('sending a report', () => {
  it('keeps what was written, also without a name and an address', async () => {
    const { send, report, database, member, item, clock } = await published();
    const sent = report({ kind: 'rights', language: 'en' });
    await send({ ...sent, name: undefined, email: undefined });
    const { rows } = await database.admin.query('SELECT * FROM report');
    expect(rows).toEqual([
      expect.objectContaining({
        ...{ id: sent.id, item_id: item, member_id: member.id, created_at: clock.now() },
        ...{ kind: 'rights', explanation: sent.explanation, language: 'en' },
        ...{ name: null, email: null, hid_at: null, acknowledged_at: null, handed_over_at: null },
        ...{ waiting_since: clock.now(), answered_at: null, objected_at: null },
      }),
    ]);
  });

  it('counts once when the same comes again, also after it has hidden the item', async () => {
    const { send, report, events, clock } = await published();
    const sent = report();
    const answer = await send(sent);
    clock.advance(HOUR);
    expect(await send(sent)).toEqual(answer);
    expect(await events()).toEqual([sent.id]);
  });

  it('refuses something else under the number of another report', async () => {
    const { send, report, events } = await published();
    const sent = report({ kind: 'mistake' });
    await send(sent);
    const others = [{ item: randomUUID() }, { kind: 'rights' }, { explanation: 'Друго нещо.' }];
    for (const other of others) {
      await expect(send({ ...sent, ...other } as typeof sent)).rejects.toMatchObject({
        code: 'conflict',
      });
    }
    expect(await events()).toEqual([sent.id]);
  });

  it('answers the same about an item that is hidden and one that does not exist', async () => {
    const { send, report, takeDown, iva, item, waiting, events } = await published();
    const waits = await waiting();
    await takeDown(iva, item);
    for (const about of [item, waits, randomUUID()]) {
      await expect(send(report({ item: about }))).rejects.toMatchObject(NOT_FOUND);
    }
    expect(await events()).toEqual([]);
  });
});

describe('the receipt of a report', () => {
  it('says whether the item can be seen, to whoever has the link', async () => {
    const { send, report, tools, clock, take, publish, iva, item } = await published();
    const sent = report();
    const sentAt = clock.now().toISOString();
    const { receipt, number } = await send(sent);
    clock.advance(DAY);
    const told = {
      ...{ number, sentAt, kind: 'alive' },
      ...{ answers: [], objection: null, canObjectUntil: null },
    };
    expect(await openReceipt(receipt, tools)).toEqual({ ...told, isHidden: true });
    await take(iva, item);
    await publish(iva, item);
    expect(await openReceipt(receipt, tools)).toEqual({ ...told, isHidden: false });
  });

  it('opens with no other key', async () => {
    const { send, report, tools } = await published();
    const { receipt } = await send(report({ kind: 'mistake' }));
    const { receipt: another } = await send(report({ kind: 'mistake' }));
    const mixed = `${receipt.slice(0, 32)}${another.slice(32)}`;
    for (const key of [mixed, 'a'.repeat(64)]) {
      await expect(openReceipt(key, tools)).rejects.toMatchObject(NOT_FOUND);
    }
    const others = { ...tools, linkSecret: 'другата тайна' };
    await expect(openReceipt(receipt, others)).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('the letter with the receipt', () => {
  it.each([
    ['bg', bg, '/signal'],
    ['en', en, '/en/report'],
  ] as const)('repeats nothing of the report, in "%s"', async (language, words, page) => {
    const { send, report, desk, post, tools } = await published();
    const sent = report({ language });
    const { receipt, number } = await send(sent);
    await acknowledgeReport(sent.id, desk);
    await acknowledgeReport(sent.id, desk);
    const [letter, ...others] = post.letters;
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ to: VERA, replyTo: TEAM });
    expect(letter?.subject).toBe(words.report.received.subject.replace('{number}', number));
    const text = letter?.text ?? '';
    expect(text).toContain(`${SITE}${page}#${receipt}`);
    expect(await openReceipt(keyIn(text), tools)).toMatchObject({ number });
    for (const said of ['Вера', 'леля', 'Донка', PHOTO.title, '{']) {
      expect(text).not.toContain(said);
    }
  });

  it('goes to nobody who has left no address', async () => {
    const { send, report, desk, post } = await published();
    const sent = report({ email: undefined });
    await send(sent);
    await acknowledgeReport(sent.id, desk);
    await acknowledgeReport(randomUUID(), desk);
    expect(post.letters).toEqual([]);
  });

  it('comes at most five times a day to one address', async () => {
    const { send, report, desk, post, clock } = await published();
    const again = async () => {
      const before = post.letters.length;
      const next = report({ kind: 'mistake' });
      await send(next);
      await acknowledgeReport(next.id, desk);
      return post.letters.length - before;
    };
    const sent: number[] = [];
    for (let time = 0; time < 6; time += 1) {
      clock.advance(1);
      sent.push(await again());
    }
    expect(sent).toEqual([1, 1, 1, 1, 1, 0]);
    clock.advance(DAY + HOUR);
    expect(await again()).toBe(1);
  });
});

describe('the letter to our team', () => {
  it.each([
    ['alive', bg.report.team.hidden],
    ['rights', bg.report.team.visible],
  ] as const)('says what "%s" is about, and what it says only on the site', async (kind, state) => {
    const { send, report, desk, post } = await published();
    const sent = report({ kind });
    const { number } = await send(sent);
    await handOverReport(sent.id, desk);
    await handOverReport(sent.id, desk);
    await handOverReport(randomUUID(), desk);
    const [letter, ...others] = post.letters;
    expect(others).toEqual([]);
    expect(letter?.to).toBe(TEAM);
    expect(letter?.subject).toContain(number);
    const text = letter?.text ?? '';
    for (const told of [
      number,
      bg.report.team.kinds[kind],
      state,
      `${SITE}/ekip/signali#${sent.id}`,
    ]) {
      expect(text).toContain(told);
    }
    for (const said of ['Вера', VERA, 'леля', PHOTO.title, '{']) expect(text).not.toContain(said);
  });

  it('is tried again when there is no such mailbox', async () => {
    const { send, report, desk, database } = await published([TEAM]);
    const sent = report();
    await send(sent);
    await expect(handOverReport(sent.id, desk)).rejects.toThrow('mailbox');
    const { rows } = await database.admin.query('SELECT handed_over_at FROM report');
    expect(rows).toEqual([{ handed_over_at: null }]);
  });
});
