import * as api from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

/** Белица, number 12, and the town beside it. */
const params = { settlement: '12' };
const NEIGHBOUR = '11';
const WISH = {
  why: 'Родът ми е оттам, ходя всяко лято и познавам летописа на училището.',
  shownAs: 'Боян Примеров, внук на учителката',
};

async function village() {
  const database = theDatabase();
  await plantAreas(database);
  await plantNames(database);
  const { ana, boyan } = await people();
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1990-05-24' } });
  const iva = await moderator(ana);
  /** Boyan asks for the village, and the team reads it. */
  const apply = async () => {
    await boyan.ask(api.applyForStewardship, { params, body: WISH });
    const { applications } = await iva.ask(api.listStewardApplications, { query: {} });
    return { id: applications[0]?.id ?? '', member: applications[0]?.member ?? '' };
  };
  return { boyan, iva, apply };
}

it('makes a member the steward of the village that they asked for, and of no other', async () => {
  const { boyan, iva, apply } = await village();
  const { id, member } = await apply();
  expect(await iva.ask(api.listStewardApplications, { query: {} })).toMatchObject({
    applications: [{ ...WISH, place: { id: '12', name: 'Белица' }, isYours: false, stewards: 0 }],
    next: null,
  });
  const accept = { params: { id }, body: { decision: 'accept' } } as const;
  await expect(boyan.ask(api.decideStewardApplication, accept)).rejects.toMatchObject({
    code: 'forbidden',
  });
  await iva.ask(api.decideStewardApplication, accept);

  expect(await boyan.ask(api.listOwnStewardships)).toMatchObject({
    stewardships: [{ place: { id: '12' }, shownAs: WISH.shownAs }],
    applications: [{ id, state: 'accepted' }],
  });
  const page = async (settlement: string) =>
    boyan.ask(api.openPlacePage, { params: { settlement } });
  expect(await page('12')).toMatchObject({ canDecide: true });
  expect(await page(NEIGHBOUR)).toMatchObject({ canDecide: false });

  await iva.ask(api.dismissSteward, { params: { id: member, ...params } });
  expect(await page('12')).toMatchObject({ canDecide: false });
});

it('tells a member why they do not become one', async () => {
  const { boyan, iva, apply } = await village();
  const { id } = await apply();
  const reason = 'Там вече има двама пазители.';
  const body = { decision: 'decline', reason } as const;
  await iva.ask(api.decideStewardApplication, { params: { id }, body });
  expect(await boyan.ask(api.listOwnStewardships)).toMatchObject({
    stewardships: [],
    applications: [{ state: 'declined', reason }],
  });
});

it('lets a steward take their name off the page, and step down', async () => {
  const { boyan, iva, apply } = await village();
  const { id } = await apply();
  await iva.ask(api.decideStewardApplication, { params: { id }, body: { decision: 'accept' } });
  const own = async () => (await boyan.ask(api.listOwnStewardships)).stewardships;
  const theirs = { params: { id: (await own())[0]?.id ?? '' } };
  await boyan.ask(api.hideStewardName, theirs);
  expect(await own()).toMatchObject([{ shownAs: null }]);
  await boyan.ask(api.stepDown, theirs);
  expect(await own()).toEqual([]);
});

it('takes no wish from whoever has not signed in', async () => {
  await village();
  const wish = connect().ask(api.applyForStewardship, { params, body: WISH });
  await expect(wish).rejects.toMatchObject({ code: 'unauthenticated' });
});
