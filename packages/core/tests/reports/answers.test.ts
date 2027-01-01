import { randomUUID } from 'node:crypto';
import { requestNumber } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { answerReport, objectToAnswer, openReceipt } from '../../src/reports/index.ts';
import { handOverObjection, sendAnswer } from '../../src/reports/letters.ts';
import { DAY, SITE } from '../accounts/tools.ts';
import { answered, published, TEAM, VERA } from './tools.ts';

const CONFLICT = { code: 'conflict' };
const NOT_FOUND = { code: 'not_found' };
const MISTAKE = { kind: 'mistake', explanation: 'Селото не е това.' } as const;
const STAYS = { outcome: 'unfounded', answer: 'Проверихме и не открихме грешка.' } as const;
const SETTLED = { outcome: 'corrected', answer: 'Поправихме мястото на снимката.' } as const;
const { object, over } = bg.report.answered;

describe('an objection to our answer', () => {
  it('stands on the receipt beside the answer, and waits for us', async () => {
    const {
      tools,
      receipt,
      object: say,
      objection,
      clock,
      happened,
      sent,
    } = await answered(MISTAKE, STAYS);
    const answeredAt = clock.now().toISOString();
    const answers = [{ answeredAt, outcome: 'unfounded', text: STAYS.answer }];
    expect(await openReceipt(receipt, tools)).toMatchObject({
      ...{ answers, objection: null, canObjectUntil: '2027-09-01' },
    });
    clock.advance(DAY);
    const objected = {
      ...{ answers, objection: { objectedAt: clock.now().toISOString(), text: objection } },
      canObjectUntil: null,
    };
    expect(await say()).toMatchObject(objected);
    expect(await openReceipt(receipt, tools)).toMatchObject(objected);
    expect(await happened('report.objected')).toEqual([sent.id]);
  });

  it('counts once when the same comes again, and another one is refused', async () => {
    const { object: say, happened, clock } = await answered(MISTAKE, STAYS);
    const first = await say();
    clock.advance(DAY);
    expect(await say()).toEqual(first);
    await expect(say('И още нещо не е вярно.')).rejects.toMatchObject(CONFLICT);
    expect(await happened('report.objected')).toHaveLength(1);
  });

  it('can be made for six months', async () => {
    const { object: say, tools, receipt, clock } = await answered(MISTAKE, STAYS);
    const { canObjectUntil } = await openReceipt(receipt, tools);
    clock.advance(new Date(`${canObjectUntil ?? ''}T12:00:00Z`).getTime() - clock.now().getTime());
    expect(await say()).toMatchObject({ canObjectUntil: null });

    const late = await answered(MISTAKE, STAYS);
    late.clock.advance(clock.now().getTime() - late.clock.now().getTime() + DAY);
    await expect(late.object()).rejects.toMatchObject(CONFLICT);
  });

  it('has nothing to object to before the answer, nor when we have done what was asked', async () => {
    const { send, report, tools, iva } = await published();
    const sent = report();
    const { receipt } = await send(sent);
    const say = async () => objectToAnswer({ token: receipt, objection: 'Не така.' }, tools);
    await expect(say()).rejects.toMatchObject(CONFLICT);
    const answer = { outcome: 'not_shown', answer: 'Скрихме страницата.' } as const;
    await answerReport(await iva.now(), { id: sent.id, ...answer }, tools);
    await expect(say()).rejects.toMatchObject(CONFLICT);
    expect(await openReceipt(receipt, tools)).toMatchObject({ canObjectUntil: null });
  });

  it('needs the link', async () => {
    const { tools } = await answered(MISTAKE, STAYS);
    const stranger = { token: 'a'.repeat(64), objection: 'Не така.' };
    await expect(objectToAnswer(stranger, tools)).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('the letter with our answer', () => {
  it('says that there is one and until when one can object, and not what it is', async () => {
    const { desk, post, sent, receipt } = await answered(MISTAKE, STAYS);
    await sendAnswer(sent.id, desk);
    await sendAnswer(sent.id, desk);
    const [letter, ...others] = post.letters;
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ id: `${sent.id}.answer`, to: VERA, replyTo: TEAM });
    expect(letter?.subject).toBe(
      bg.report.answered.subject.replace('{number}', requestNumber(sent.id)),
    );
    expect(letter?.text).toContain(`${SITE}/signal#${receipt}\n`);
    expect(letter?.text).toContain(object.replace('{day}', '1 септември 2027 г.'));
    expect(letter?.text).not.toContain(STAYS.answer);
    expect(letter?.text).not.toContain(MISTAKE.explanation);
  });

  it('comes again after the last answer, in the language of the report', async () => {
    const {
      desk,
      post,
      sent,
      receipt,
      object: say,
      reply,
    } = await answered({ ...MISTAKE, language: 'en' }, STAYS);
    await say();
    await reply(SETTLED);
    await sendAnswer(sent.id, desk);
    const [letter] = post.letters;
    expect(letter).toMatchObject({ id: `${sent.id}.final`, to: VERA });
    expect(letter?.text).toContain(`${SITE}/en/report#${receipt}\n`);
    expect(letter?.text).toContain(en.report.answered.over);
  });

  it('offers no objection to somebody whose wish was done', async () => {
    const { desk, post, send, report, iva, tools } = await published();
    const sent = report();
    await send(sent);
    const answer = { outcome: 'not_shown', answer: 'Скрихме страницата.' } as const;
    await answerReport(await iva.now(), { id: sent.id, ...answer }, tools);
    await sendAnswer(sent.id, desk);
    expect(post.letters[0]?.text).toContain(over);
  });

  it('goes to nobody without an address, an answer or a report', async () => {
    const { desk, post, sent } = await answered({ ...MISTAKE, email: undefined }, STAYS);
    await sendAnswer(sent.id, desk);
    await sendAnswer(randomUUID(), desk);
    const waiting = await published();
    const unanswered = waiting.report(MISTAKE);
    await waiting.send(unanswered);
    await sendAnswer(unanswered.id, waiting.desk);
    expect([...post.letters, ...waiting.post.letters]).toEqual([]);
  });
});

describe('the letter about an objection', () => {
  it('tells our team where it waits, and not what it says', async () => {
    const { desk, post, sent, object: say, objection } = await answered(MISTAKE, STAYS);
    await say();
    await handOverObjection(sent.id, desk);
    await handOverObjection(sent.id, desk);
    const [letter, ...others] = post.letters;
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ id: `${sent.id}.objection`, to: TEAM });
    expect(letter?.text).toContain(`${SITE}/ekip/signali#${sent.id}\n`);
    expect(letter?.text).not.toContain(objection);
  });

  it('is not sent when nothing waits any more', async () => {
    const { desk, post, sent, object: say, reply } = await answered(MISTAKE, STAYS);
    await handOverObjection(sent.id, desk);
    await say();
    await reply(SETTLED);
    await handOverObjection(sent.id, desk);
    expect(post.letters).toEqual([]);
  });

  it('is tried again when there is no such mailbox', async () => {
    const { desk, sent, object: say } = await answered(MISTAKE, STAYS, [TEAM]);
    await say();
    await expect(handOverObjection(sent.id, desk)).rejects.toThrow('The mailbox of the team');
  });
});
