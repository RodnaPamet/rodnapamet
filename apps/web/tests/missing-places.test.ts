import * as api from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { moderator, people, theDatabase } from './people.ts';

/** A quarter near Белица, number 12, that has no page. */
const WISH = {
  name: 'Долна махала',
  kind: 'hamlet',
  status: 'abandoned',
  near: '12',
  point: { latitude: 42.905, longitude: 25.51 },
  history: 'Двайсет къщи край реката, напуснати около 1960 година.',
  source: 'Разказ на баба ми',
} as const;

async function valley() {
  const database = theDatabase();
  await plantAreas(database);
  await plantNames(database);
  const { ana, boyan } = await people();
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1990-05-24' } });
  const iva = await moderator(ana);
  await boyan.ask(api.tellOfMissingPlace, { body: WISH });
  const { places } = await iva.ask(api.listMissingPlaces, { query: {} });
  return { boyan, iva, places, params: { id: places[0]?.id ?? '' } };
}

it('gives a missing hamlet a page after the team has accepted it', async () => {
  const { boyan, iva, places, params } = await valley();
  expect(places).toMatchObject([{ ...WISH, near: { id: '12', name: 'Белица' } }]);
  const accept = { params, body: { decision: 'accept' } } as const;
  await expect(boyan.ask(api.decideMissingPlace, accept)).rejects.toMatchObject({
    code: 'forbidden',
  });

  const { became } = await iva.ask(api.decideMissingPlace, accept);
  expect(became).toMatchObject({ name: WISH.name });
  expect(await boyan.ask(api.listOwnMissingPlaces)).toMatchObject({
    places: [{ name: WISH.name, state: 'accepted', became: { id: became?.id } }],
  });
  const settlement = became?.id ?? '';
  expect(await boyan.ask(api.openPlacePage, { params: { settlement } })).toMatchObject({
    facts: { ours: WISH.name, history: { text: WISH.history, source: WISH.source } },
  });
});

it('tells a member why a place gets no page', async () => {
  const { boyan, iva, params } = await valley();
  const reason = 'Това е старото име на самата Белица.';
  await iva.ask(api.decideMissingPlace, { params, body: { decision: 'decline', reason } });
  expect(await boyan.ask(api.listOwnMissingPlaces)).toMatchObject({
    places: [{ state: 'declined', reason, became: null }],
  });
});
