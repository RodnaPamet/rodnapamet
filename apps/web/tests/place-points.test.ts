import { listPlacePoints } from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'only for this test, and long enough for it');
});

it('gives everybody all places at once, to keep for an hour', async () => {
  const database = await testDatabase();
  await plantAreas(database);
  useDatabase(database);
  const browser = connect();

  const bulgarian = await browser.ask(listPlacePoints, { query: { language: 'bg' } });
  expect(bulgarian).toMatchObject({
    municipalities: [
      { name: 'Севлиево', places: [] },
      { name: 'Трявна', places: [{ name: 'Трявна' }, {}, {}, {}] },
      { name: 'Костур', places: [{ name: 'Загоричани' }] },
      { name: 'Охрид', places: [{ name: 'Охрид' }] },
    ],
  });
  expect(browser.last()?.headers.get('cache-control')).toBe('private, max-age=3600');

  const english = await browser.ask(listPlacePoints, { query: { language: 'en' } });
  expect(english).toMatchObject({ municipalities: [{ name: 'Sevlievo' }, {}, {}, {}] });
});
