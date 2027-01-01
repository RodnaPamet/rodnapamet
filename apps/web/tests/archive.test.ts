import { randomBytes, randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { beginItem, fingerprintOf } from '@rodnapamet/core/archive';
import { memoryQuarantine, type MemoryQuarantine } from '@rodnapamet/core/testing';
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import type * as Settings from '../src/server/settings.ts';
import { connect } from './connect.ts';
import { ANA, BOYAN, join, theDatabase } from './people.ts';

const here = vi.hoisted((): { quarantine?: MemoryQuarantine } => ({}));
vi.mock('@rodnapamet/core/quarantine/s3', () => ({ s3Quarantine: () => here.quarantine }));

const SOUND = randomBytes(1000);
let quarantine = memoryQuarantine();
let boyan: Awaited<ReturnType<typeof join>>;
let item: { id: string };
let sound: api.AnnouncedFile;

beforeEach(async () => {
  quarantine = memoryQuarantine();
  here.quarantine = quarantine;
  boyan = await join(BOYAN);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
  const { rows } = await theDatabase().admin.query<{ id: string }>('SELECT id FROM member');
  const id = rows[0]?.id ?? expect.fail();
  const tools = { database: theDatabase(), clock: { now: () => new Date() } };
  item = { id: await beginItem({ kind: 'member', id }, { kind: 'audio' }, tools) };
  const { fingerprint, size } = await fingerprintOf(new Blob([SOUND]).stream());
  sound = { type: 'audio/mpeg', size, fingerprint: fingerprint.toString('hex') };
});

it('takes a file from the announcement to its arrival', async () => {
  const announced = await boyan.ask(api.announceFile, { params: item, body: sound });
  expect(announced).toMatchObject({ state: 'awaited', missing: [1] });
  const params = { id: announced.id };

  const { addresses } = await boyan.ask(api.askForAddresses, { params, body: { parts: [1] } });
  expect(await boyan.ask(api.fileHasArrived, { params })).toEqual(announced);
  expect(await quarantine.receive(addresses[0]?.address ?? '', SOUND)).toBe(200);
  expect(await boyan.ask(api.fileHasArrived, { params })).toEqual({
    ...{ id: announced.id, state: 'arrived', missing: [] },
  });
});

it('removes one, and then it is no longer there', async () => {
  const { id } = await boyan.ask(api.announceFile, { params: item, body: sound });
  await expect(boyan.ask(api.removeFile, { params: { id } })).resolves.toEqual({});
  for (const gone of [id, randomUUID()]) {
    await expect(boyan.ask(api.removeFile, { params: { id: gone } })).rejects.toMatchObject({
      code: 'not_found',
    });
  }
});

it('is for members who have told us their age, each with their own items', async () => {
  const ana = await join(ANA);
  const announce = (who: typeof boyan) => who.ask(api.announceFile, { params: item, body: sound });
  await expect(announce(connect())).rejects.toMatchObject({ code: 'unauthenticated' });
  await expect(announce(ana)).rejects.toMatchObject({ code: 'forbidden' });
  await ana.ask(api.fillInProfile, { body: { name: 'Ана Примерова', bornOn: '1980-05-24' } });
  await expect(announce(ana)).rejects.toMatchObject({ code: 'not_found' });
});

it('says for now that it can not, where the site has no storage for it', async () => {
  const { id } = await boyan.ask(api.announceFile, { params: item, body: sound });
  vi.resetModules();
  const place = '../src/server/settings.ts';
  onTestFinished(() => {
    vi.doUnmock(place);
  });
  vi.doMock(place, async (original) => {
    const real = await original<typeof Settings>();
    return { ...real, settings: () => ({ ...real.settings(), uploads: undefined }) };
  });
  const params = { id };
  const announce = () => boyan.ask(api.announceFile, { params: item, body: sound });
  await expect(announce()).rejects.toMatchObject({ code: 'unavailable' });
  await expect(boyan.ask(api.removeFile, { params })).resolves.toEqual({});
});
