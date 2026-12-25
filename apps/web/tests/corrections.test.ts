import * as api from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

/** Белица, number 12. */
const params = { settlement: '12' };

async function village() {
  const database = theDatabase();
  await plantAreas(database);
  await plantNames(database);
  const { ana, boyan } = await people();
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1990-05-24' } });
  return { boyan, iva: await moderator(ana) };
}

const HISTORY = {
  text: 'Селото е основано от трима братя, дошли отвъд планината.',
  source: 'Летописът на училището',
};
const SOURCE = 'От баба ми, която е родена там';

it('takes a correction from a member and lets our team put it on the page', async () => {
  const { boyan, iva } = await village();
  const { version, facts, canDecide } = await boyan.ask(api.openPlacePage, { params });
  expect({ version, canDecide }).toEqual({ version: 1, canDecide: false });

  const { ours, point, names } = facts;
  const wanted = names.map(({ language, name, kind, since, until }) => {
    return { language, name, kind, since, until };
  });
  const body = { version, facts: { ours, point, names: wanted, history: HISTORY }, source: SOURCE };
  expect(await boyan.ask(api.suggestCorrection, { params, body })).toEqual({});
  expect(await boyan.ask(api.listOwnCorrections, { query: params })).toMatchObject({
    corrections: [{ state: 'waiting', source: SOURCE }],
  });

  const { corrections } = await iva.ask(api.listCorrections, { query: {} });
  expect(corrections).toMatchObject([
    { place: { id: '12', name: 'Белица' }, changes: { history: { before: null, after: HISTORY } } },
  ]);
  const id = corrections[0]?.id ?? '';
  await iva.ask(api.decideCorrection, { params: { id }, body: { decision: 'accept' } });
  expect(await boyan.ask(api.openPlacePage, { params })).toMatchObject({
    version: 2,
    facts: { history: HISTORY },
  });
  expect(await boyan.ask(api.listOwnCorrections, { query: params })).toMatchObject({
    corrections: [{ state: 'accepted' }],
  });
});

it('returns a page to an older version in one action', async () => {
  const { iva } = await village();
  const { version, facts } = await iva.ask(api.openPlacePage, { params });
  const body = { version, facts: { ...facts, history: HISTORY }, source: SOURCE };
  await iva.ask(api.suggestCorrection, { params, body });
  const { corrections } = await iva.ask(api.listCorrections, { query: params });
  const accept = {
    params: { id: corrections[0]?.id ?? '' },
    body: { decision: 'accept' },
  } as const;
  await iva.ask(api.decideCorrection, accept);

  const { versions } = await iva.ask(api.listVersions, { params, query: {} });
  expect(versions.map(({ number }) => number)).toEqual([2, 1]);
  await iva.ask(api.restoreVersion, { params, body: { number: 1, version: 2 } });
  expect(await iva.ask(api.openPlacePage, { params })).toMatchObject({
    version: 3,
    facts: { history: null },
  });
});

it('answers only members, and shows what waits only to those who decide', async () => {
  const { boyan } = await village();
  await expect(connect().ask(api.openPlacePage, { params })).rejects.toMatchObject({
    code: 'unauthenticated',
  });
  await expect(boyan.ask(api.listCorrections, { query: {} })).rejects.toMatchObject({
    code: 'forbidden',
  });
  await expect(boyan.ask(api.listVersions, { params, query: {} })).rejects.toMatchObject({
    code: 'forbidden',
  });
});
