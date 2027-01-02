import * as api from '@rodnapamet/contracts';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { people, theDatabase } from './people.ts';

it('everybody can read the figures of the years that are over', async () => {
  await people();
  const { admin } = theDatabase();
  await admin.query('ALTER TABLE yearly_figure DROP CONSTRAINT yearly_figure_is_of_our_time');
  await admin.query(
    "INSERT INTO yearly_figure (year, name, count) VALUES (2026, 'seal', 2), (2126, 'seal', 3)",
  );
  const { ask, last } = connect();
  expect(await ask(api.listFigures)).toEqual({ years: [{ year: 2026, figures: { seal: 2 } }] });
  expect(last()?.headers.get('cache-control')).toContain('max-age=3600');
});
