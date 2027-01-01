import { randomUUID } from 'node:crypto';
import { requestNumber } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { answerReport, listReports, readReport } from '../../src/reports/index.ts';
import { DAY, HOUR } from '../accounts/tools.ts';
import { BELITSA, PHOTO } from '../archive/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { answered, published, VERA } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const CONFLICT = { code: 'conflict' };
const NOT_FOUND = { code: 'not_found' };
const MISTAKE = { kind: 'mistake', explanation: 'Селото не е това.' } as const;
const STAYS = { outcome: 'unfounded', answer: 'Проверихме и не открихме грешка.' } as const;
const SETTLED = { outcome: 'corrected', answer: 'Поправихме мястото на снимката.' } as const;

describe('the reports that wait for our answer', () => {
  it('are listed with the one that has waited longest first, and without what was written', async () => {
    const { iva, send, report, item, tools, clock } = await published();
    const [first, second] = [report(MISTAKE), report({ kind: 'rights' })];
    const sentAt = clock.now().toISOString();
    await send(first);
    clock.advance(HOUR);
    await send(second);
    const { reports, next } = await listReports(await iva.now(), {}, tools);
    expect(reports).toEqual([
      {
        ...{ id: first.id, number: requestNumber(first.id), kind: 'mistake' },
        ...{ sentAt, waitsSince: sentAt, isObjectedTo: false, outcome: null },
        item: { id: item, kind: 'photo', title: PHOTO.title, isShown: true },
      },
      expect.objectContaining({ id: second.id }),
    ]);
    expect(next).toBeNull();
  });

  it('come a page at a time', async () => {
    const { iva, database, report, send, tools } = await published();
    const sent = report(MISTAKE);
    await send(sent);
    await database.admin.query(
      `INSERT INTO report (id, created_at, item_id, member_id, kind, explanation, language)
       SELECT gen_random_uuid(), created_at - n * interval '1 minute', item_id, member_id, kind, explanation, language
       FROM report, generate_series(1, 50) n`,
    );
    const first = await listReports(await iva.now(), {}, tools);
    expect(first.reports).toHaveLength(50);
    expect(first.reports.map(({ id }) => id)).not.toContain(sent.id);
    const rest = await listReports(await iva.now(), { after: first.next ?? '' }, tools);
    expect(rest).toMatchObject({ reports: [{ id: sent.id }], next: null });
  });

  it('leave the list when they are answered, and come back with an objection', async () => {
    const { iva, tools, object, sent, clock, reply } = await answered(MISTAKE, STAYS);
    const waiting = async () => (await listReports(await iva.now(), {}, tools)).reports;
    const done = async () =>
      (await listReports(await iva.now(), { answered: 'yes' }, tools)).reports;
    expect(await waiting()).toEqual([]);
    expect(await done()).toMatchObject([
      { id: sent.id, waitsSince: null, outcome: 'unfounded', isObjectedTo: false },
    ]);

    clock.advance(DAY);
    await object();
    const waitsSince = clock.now().toISOString();
    expect(await waiting()).toMatchObject([
      { id: sent.id, waitsSince, outcome: 'unfounded', isObjectedTo: true },
    ]);
    expect(await done()).toEqual([]);

    await reply(SETTLED);
    expect(await waiting()).toEqual([]);
    expect(await done()).toMatchObject([
      { id: sent.id, waitsSince: null, outcome: 'corrected', isObjectedTo: true },
    ]);
  });
});

describe('who judges a report', () => {
  it('is never whoever has brought the item, nor somebody who looks after its settlement', async () => {
    const { ana, iva, boyan, send, report, tools, staff } = await published();
    const sent = report(MISTAKE);
    await send(sent);
    await makeSteward(await ana.now(), (await iva.now()).member, BELITSA, tools);
    await staff.addApp(boyan.session);
    expect(await listReports(await iva.now(), {}, tools)).toEqual({ reports: [], next: null });
    for (const somebody of [iva, boyan]) {
      const who = await somebody.now();
      await expect(readReport(who, sent.id, tools)).rejects.toMatchObject(FORBIDDEN);
      const reply = answerReport(who, { id: sent.id, ...STAYS }, tools);
      await expect(reply).rejects.toMatchObject(FORBIDDEN);
    }
    await expect(listReports(await boyan.now(), {}, tools)).rejects.toMatchObject(FORBIDDEN);
    expect(await readReport(await ana.now(), sent.id, tools)).toMatchObject({ id: sent.id });
  });

  it('hears that there is no such report', async () => {
    const { iva, tools } = await published();
    const who = await iva.now();
    await expect(readReport(who, randomUUID(), tools)).rejects.toMatchObject(NOT_FOUND);
    const reply = answerReport(who, { id: randomUUID(), ...STAYS }, tools);
    await expect(reply).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('an opened report', () => {
  it('shows what was written and by whom, and our record says who has opened it', async () => {
    const { iva, send, report, item, tools, acts, clock } = await published();
    const sent = report();
    const hidAt = clock.now().toISOString();
    await send(sent);
    const before = await acts();
    const opened = await readReport(await iva.now(), sent.id, tools);
    expect(opened).toMatchObject({
      ...{ id: sent.id, kind: 'alive', explanation: sent.explanation, language: 'bg' },
      ...{ name: 'Вера Примерова', email: VERA, hidAt, item: { id: item, isShown: false } },
      ...{ answers: [], objection: null, needsAnother: false, outcomes: ['not_shown'] },
    });
    expect(await acts()).toEqual([...before, { action: 'report_opened', item, by: iva.id }]);
  });

  it('says what can be answered while the item is as it is', async () => {
    const { iva, send, report, tools } = await published();
    const sent = report({ ...MISTAKE, name: undefined, email: undefined });
    await send(sent);
    expect(await readReport(await iva.now(), sent.id, tools)).toMatchObject({
      ...{ name: null, email: null, hidAt: null, outcomes: ['corrected', 'unfounded'] },
    });
  });
});

describe('our answer', () => {
  it('is kept, goes on its way and stands in our record', async () => {
    const { iva, sent, item, tools, acts, clock, happened } = await answered(MISTAKE, STAYS);
    expect(await readReport(await iva.now(), sent.id, tools)).toMatchObject({
      answers: [
        { ...{ answeredAt: clock.now().toISOString() }, outcome: 'unfounded', text: STAYS.answer },
      ],
      ...{ outcomes: [], needsAnother: false, waitsSince: null },
    });
    expect(await happened('report.answered')).toEqual([sent.id]);
    expect(await acts()).toContainEqual({ action: 'report_answered', item, by: iva.id });
  });

  it('has to be true of the item: whoever says that it is hidden hides it first', async () => {
    const { iva, item, send, report, tools, takeDown } = await published();
    const sent = report({ kind: 'rights' });
    await send(sent);
    const say = async (outcome: 'not_shown' | 'unfounded') =>
      answerReport(await iva.now(), { id: sent.id, outcome, answer: STAYS.answer }, tools);
    await expect(say('not_shown')).rejects.toMatchObject(CONFLICT);
    await takeDown(iva, item);
    await expect(say('unfounded')).rejects.toMatchObject(CONFLICT);
    await say('not_shown');
    expect(await readReport(await iva.now(), sent.id, tools)).toMatchObject({
      outcome: 'not_shown',
    });
  });

  it('is given once', async () => {
    const { ana, sent, tools, happened } = await answered(MISTAKE, STAYS);
    const again = answerReport(await ana.now(), { id: sent.id, ...SETTLED }, tools);
    await expect(again).rejects.toMatchObject(CONFLICT);
    expect(await happened('report.answered')).toHaveLength(1);
  });

  it('comes from somebody else after an objection, and is then the last one', async () => {
    const { ana, iva, sent, tools, object, objection, clock } = await answered(MISTAKE, STAYS);
    const answeredAt = clock.now().toISOString();
    clock.advance(DAY);
    await object();
    const objectedAt = clock.now().toISOString();
    expect(await readReport(await iva.now(), sent.id, tools)).toMatchObject({
      ...{ needsAnother: true, objection: { objectedAt, text: objection } },
    });
    const own = answerReport(await iva.now(), { id: sent.id, ...SETTLED }, tools);
    await expect(own).rejects.toMatchObject(FORBIDDEN);

    clock.advance(DAY);
    expect(await readReport(await ana.now(), sent.id, tools)).toMatchObject({
      ...{ needsAnother: false, outcomes: ['corrected', 'unfounded'] },
    });
    await answerReport(await ana.now(), { id: sent.id, ...SETTLED }, tools);
    expect(await readReport(await iva.now(), sent.id, tools)).toMatchObject({
      answers: [
        { answeredAt, outcome: 'unfounded', text: STAYS.answer },
        { answeredAt: clock.now().toISOString(), outcome: 'corrected', text: SETTLED.answer },
      ],
      ...{ outcomes: [], outcome: 'corrected', needsAnother: false },
    });
    await expect(object('И това не е вярно.')).rejects.toMatchObject(CONFLICT);
  });
});
