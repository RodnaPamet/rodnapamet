import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { askToConfirm } from '@rodnapamet/core/data-requests/letters';
import { describe, expect, it } from 'vitest';
import { connect } from './connect.ts';
import { BOYAN, people, send, worker } from './people.ts';

/** Vera, who has no account, asks for the data of somebody who had one. */
async function vera() {
  const { ask } = connect();
  const id = randomUUID();
  await ask(api.sendDataRequest, {
    body: {
      id,
      name: 'Вера Примерова',
      email: 'vera@example.org',
      language: 'bg',
      subject: 'deceased',
      personName: 'Боян Примеров',
      wish: 'copy',
      details: 'Той ми беше дядо.',
    },
  });
  const { tools, token } = worker();
  await askToConfirm(id, tools);
  await ask(api.confirmDataRequest, { body: { token: token() } });
  return { id };
}

describe('a request about data', () => {
  it('is found, opened, given more time and answered by our team', async () => {
    const { ana } = await people();
    const params = await vera();
    const { requests } = await ana.ask(api.listDataRequests, { query: {} });
    expect(requests).toMatchObject([{ ...params, wish: 'copy', closedAt: null }]);
    expect(JSON.stringify(requests)).not.toContain('Примеров');

    const opened = await ana.ask(api.openDataRequest, { params });
    expect(opened).toMatchObject({ email: 'vera@example.org', canExtend: true, others: [] });
    await ana.ask(api.extendDataRequest, { params, body: { because: 'Чакаме архива.' } });
    const again = ana.ask(api.extendDataRequest, { params, body: { because: 'Още чакаме.' } });
    await expect(again).rejects.toMatchObject({ code: 'conflict' });

    const answer = { outcome: 'refused', text: 'Няма такъв профил.' } as const;
    await ana.ask(api.answerDataRequest, { params, body: answer });
    expect((await ana.ask(api.listDataRequests, { query: {} })).requests).toEqual([]);
    const { requests: answered } = await ana.ask(api.listDataRequests, {
      query: { answered: 'yes' },
    });
    expect(answered).toMatchObject([{ ...params, isExtended: true, outcome: 'refused' }]);

    const { acts } = await ana.ask(api.listActs, { query: {} });
    expect(acts.slice(0, 3)).toMatchObject(
      ['request_answered', 'request_extended', 'request_opened'].map((action) => ({
        action,
        to: null,
        request: { ...params, number: opened.number },
      })),
    );
  });

  it('says whose account it is about, and the family waits two weeks for the copy', async () => {
    const { ana } = await people();
    const params = await vera();
    const { member } = await ana.ask(api.findMember, { body: { by: 'email', email: BOYAN } });
    const body = { member: member?.id ?? '' };
    const { leavesAt } = await ana.ask(api.reportDeath, { params, body });
    const { deceased } = await ana.ask(api.openDataRequest, { params });
    expect(deceased).toEqual([{ ...body, leavesAt, canCopy: false, copiedAt: null }]);
    const copy = ana.ask(api.copyForHeirs, { params, body });
    await expect(copy).rejects.toMatchObject({ code: 'conflict' });
  });

  it('is answered with words, and never with an ЕГН in them', async () => {
    const { ana } = await people();
    const { id } = await vera();
    for (const [address, body] of [
      ['answer', { outcome: 'done', text: '' }],
      ['answer', { outcome: 'later', text: 'Скоро.' }],
      ['answer', { outcome: 'done', text: 'Ето го: 7523169263' }],
      ['extension', { because: '' }],
      ['extension', { because: 'x'.repeat(1001) }],
      ['deaths', { member: 'boyan' }],
      ['copies', {}],
    ] as const) {
      const { status } = await send(ana, 'POST', `data-requests/${id}/${address}`, body);
      expect(status).toBe(400);
    }
    const { requests } = await ana.ask(api.listDataRequests, { query: {} });
    expect(requests).toMatchObject([{ isExtended: false, closedAt: null }]);
  });

  it('is nothing for visitors and for other members', async () => {
    const { boyan } = await people();
    const params = await vera();
    const about = { params, body: { member: randomUUID() } };
    for (const [who, code] of [
      [connect(), 'unauthenticated'],
      [boyan, 'forbidden'],
    ] as const) {
      const refused = { code };
      await expect(who.ask(api.listDataRequests, { query: {} })).rejects.toMatchObject(refused);
      await expect(who.ask(api.openDataRequest, { params })).rejects.toMatchObject(refused);
      const more = who.ask(api.extendDataRequest, { params, body: { because: 'Чакаме.' } });
      await expect(more).rejects.toMatchObject(refused);
      const answer = who.ask(api.answerDataRequest, {
        params,
        body: { outcome: 'done', text: 'Готово.' },
      });
      await expect(answer).rejects.toMatchObject(refused);
      await expect(who.ask(api.reportDeath, about)).rejects.toMatchObject(refused);
      await expect(who.ask(api.copyForHeirs, about)).rejects.toMatchObject(refused);
    }
  });
});
