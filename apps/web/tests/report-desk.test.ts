import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { requestNumber } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

const ANSWER = { outcome: 'unfounded', answer: 'Проверихме и мястото е вярно.' } as const;

/** A visitor says that something is wrong with a photograph, and there are two of us. */
async function reported() {
  const { ana, boyan } = await people();
  const iva = await moderator(ana);
  await plantAreas(theDatabase());
  await plantExamples(theDatabase().admin, '12');
  const visitor = connect();
  const body: api.Report = {
    ...{ id: randomUUID(), item: EXAMPLES.photo, kind: 'mistake', language: 'bg', isTrue: true },
    explanation: 'Селото на снимката е друго.',
  };
  const { receipt: token } = await visitor.ask(api.sendReport, { body });
  return { ana, boyan, iva, visitor, token, params: { id: body.id } };
}

it('our team answers, whoever reported objects, and somebody else of us has the last word', async () => {
  const { ana, iva, visitor, token, params } = await reported();
  const number = requestNumber(params.id);
  const waiting = {
    reports: [{ id: params.id, number, waitsSince: expect.any(String) as string }],
  };
  expect(await iva.ask(api.listReports, { query: {} })).toMatchObject(waiting);
  const opened = await iva.ask(api.openReport, { params });
  expect(opened).toMatchObject({ explanation: 'Селото на снимката е друго.', answers: [] });
  expect(await iva.ask(api.answerReport, { params, body: ANSWER })).toEqual({});
  expect(await iva.ask(api.listReports, { query: {} })).toMatchObject({ reports: [] });

  const receipt = await visitor.ask(api.openReceipt, { body: { token } });
  expect(receipt).toMatchObject({ answers: [{ outcome: 'unfounded', text: ANSWER.answer }] });
  const objection = { token, objection: 'Не е вярно, там съм роден.' };
  const objected = await visitor.ask(api.objectToAnswer, { body: objection });
  expect(objected).toMatchObject({ objection: { text: objection.objection } });

  const own = iva.ask(api.answerReport, { params, body: ANSWER });
  await expect(own).rejects.toMatchObject({ code: 'forbidden' });
  await ana.ask(api.answerReport, { params, body: { ...ANSWER, outcome: 'corrected' } });
  expect(await visitor.ask(api.openReceipt, { body: { token } })).toMatchObject({
    answers: [{ outcome: 'unfounded' }, { outcome: 'corrected' }],
  });
  const answered = await iva.ask(api.listReports, { query: { answered: 'yes' } });
  expect(answered).toMatchObject({ reports: [{ id: params.id, outcome: 'corrected' }] });
});

it('nobody else can read a report, and no link is as good as another', async () => {
  const { boyan, visitor, params } = await reported();
  for (const somebody of [boyan, visitor]) {
    await expect(somebody.ask(api.listReports, { query: {} })).rejects.toMatchObject({
      code: somebody === boyan ? 'forbidden' : 'unauthenticated',
    });
    await expect(somebody.ask(api.openReport, { params })).rejects.toThrow();
    await expect(somebody.ask(api.answerReport, { params, body: ANSWER })).rejects.toThrow();
  }
  const forged = { token: 'a'.repeat(64), objection: 'Не е вярно, там съм роден.' };
  await expect(visitor.ask(api.objectToAnswer, { body: forged })).rejects.toMatchObject({
    status: 404,
  });
});
