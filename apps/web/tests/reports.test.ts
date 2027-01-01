import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { requestNumber } from '@rodnapamet/domain';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

const { photo, talk } = EXAMPLES;
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'only for this test, and long enough for it');
  vi.stubEnv('LINK_SECRET', 'also only for this test, and long enough');
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  useDatabase(database);
});

const report = (changes: Partial<api.Report> = {}): api.Report => ({
  id: randomUUID(),
  item: photo,
  kind: 'mistake',
  explanation: 'Селото на снимката е друго.',
  language: 'bg',
  isTrue: true,
  ...changes,
});

it('anybody can say that something is wrong, and finds it again with the link they got', async () => {
  const { ask, last } = connect();
  const body = report();
  const sent = await ask(api.sendReport, { body });
  expect(last()?.status).toBe(202);
  expect(sent).toMatchObject({ number: requestNumber(body.id), isHidden: false });

  const receipt = await connect().ask(api.openReceipt, { body: { token: sent.receipt } });
  expect(receipt).toMatchObject({ number: sent.number, kind: 'mistake', isHidden: false });
  // Whoever has no link learns nothing, not even that there is a report.
  const token = 'a'.repeat(64);
  await expect(ask(api.openReceipt, { body: { token } })).rejects.toMatchObject({ status: 404 });
});

it('an item with somebody who is alive is gone at once', async () => {
  const visitor = connect();
  const body = report({ item: talk, kind: 'alive', explanation: 'Баба Донка е жива и здрава.' });
  const sent = await visitor.ask(api.sendReport, { body });
  expect(sent.isHidden).toBe(true);
  await expect(
    visitor.ask(api.readPage, { params: { id: talk, number: '1' } }),
  ).rejects.toMatchObject({ status: 404 });

  // A second press brings the same receipt, and whoever comes later finds nothing to report.
  expect(await visitor.ask(api.sendReport, { body })).toEqual(sent);
  await expect(visitor.ask(api.sendReport, { body: report({ item: talk }) })).rejects.toMatchObject(
    { status: 404 },
  );
});

it('takes no report without the word that it is true, nor with a number of a person', async () => {
  const { ask } = connect();
  const wrong: readonly [object, string][] = [
    [{ isTrue: false }, 'body.isTrue'],
    [{ explanation: 'Късо.' }, 'body.explanation'],
    [{ explanation: 'Това е ЕГН 7523169263 на баба.' }, 'body.explanation'],
    [{ email: 'не е адрес' }, 'body.email'],
  ];
  for (const [changes, field] of wrong) {
    const body = { ...report(), ...changes } as api.Report;
    await expect(ask(api.sendReport, { body })).rejects.toMatchObject({
      details: { fields: [field] },
    });
  }
});

it('nobody buries an item under reports', { timeout: 20_000 }, async () => {
  const send = (place: number) =>
    connect({ 'x-forwarded-for': `192.0.2.${String(place)}` }).ask(api.sendReport, {
      body: report(),
    });
  // From the sixth on the device does a small task for it.
  for (let place = 1; place <= 8; place += 1) await send(place);
  // Eleven more, whose tasks would take too long here. Only tasks have been counted three times.
  const { rowCount } = await database.admin.query('UPDATE rate_limit SET used = 14 WHERE used = 3');
  expect(rowCount, 'for this item, and for all together').toBe(2);
  await send(20);
  await expect(send(21)).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
});
