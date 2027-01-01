import * as api from '@rodnapamet/contracts';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

const params = { id: EXAMPLES.book, number: '1' };

/** A book that everybody can read, Boyan, who has a new account, and Iva of our team. */
async function library() {
  const database = theDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  const { ana, boyan } = await people();
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1990-05-24' } });
  return { boyan, iva: await moderator(ana) };
}

it('takes a correction of a text from a member, and everybody reads it once our team has said yes', async () => {
  const { boyan, iva } = await library();
  const { version, text, takesEffect } = await boyan.ask(api.openText, { params });
  expect({ version, takesEffect }).toEqual({ version: 1, takesEffect: false });

  const better = text.replace('ПѢСНИ', 'НАРОДНИ ПѢСНИ');
  const body = { version, text: better, isWhole: true };
  expect(await boyan.ask(api.correctText, { params, body })).toEqual({ state: 'waiting' });
  const visitor = connect();
  expect(await visitor.ask(api.readPage, { params })).toMatchObject({ text, isChecked: false });
  const find = (typed: string) =>
    visitor.ask(api.searchPages, { params: { id: EXAMPLES.book }, query: { typed } });
  expect(await find('народни песни')).toMatchObject({ count: 0, pages: [] });

  const { corrections } = await iva.ask(api.listTextCorrections, { query: {} });
  expect(corrections).toMatchObject([
    { item: { id: EXAMPLES.book }, number: 1, changes: [{ after: ['НАРОДНИ ПѢСНИ'] }] },
  ]);
  const id = corrections[0]?.id ?? '';
  await iva.ask(api.decideTextCorrection, { params: { id }, body: { decision: 'accept' } });
  expect(await visitor.ask(api.readPage, { params })).toMatchObject({
    text: better,
    isChecked: true,
  });
  expect((await find('народни песни')).pages[0]?.extract.slice(0, 3)).toEqual([
    { text: 'НАРОДНИ', isFound: true },
    { text: ' ', isFound: false },
    { text: 'ПѢСНИ', isFound: true },
  ]);
});

it('brings an older version of a text back in one action', async () => {
  const { iva } = await library();
  const { version, text } = await iva.ask(api.openText, { params });
  const body = { version, text: `${text}\nСофия`, isWhole: false };
  expect(await iva.ask(api.correctText, { params, body })).toEqual({ state: 'accepted' });
  const { versions } = await iva.ask(api.listTextVersions, { params, query: {} });
  expect(versions.map(({ number }) => number)).toEqual([2, 1]);
  await iva.ask(api.restoreText, { params, body: { number: 1, version: 2 } });
  expect(await iva.ask(api.openText, { params })).toMatchObject({ version: 3, text });
});

it('answers only members, and shows what waits only to those who decide', async () => {
  const { boyan } = await library();
  await expect(connect().ask(api.openText, { params })).rejects.toMatchObject({
    code: 'unauthenticated',
  });
  await expect(boyan.ask(api.listTextCorrections, { query: {} })).rejects.toMatchObject({
    code: 'forbidden',
  });
  await expect(boyan.ask(api.listTextVersions, { params, query: {} })).rejects.toMatchObject({
    code: 'forbidden',
  });
});

it('opens the text of a recording with the part in which one hears it', async () => {
  const { boyan } = await library();
  const second = { id: EXAMPLES.talk, number: '2' };
  expect(await boyan.ask(api.openText, { params: second })).toMatchObject({
    ...{
      size: { width: 1, height: 1 },
      sound: { part: 2, seconds: 245, from: 0, to: 245 },
      takesEffect: false,
    },
  });
});
