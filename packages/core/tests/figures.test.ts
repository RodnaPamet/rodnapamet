import { expect, it } from 'vitest';
import { listFigures } from '../src/figures.ts';
import { sealItem } from '../src/reviews/index.ts';
import { suspend } from '../src/console/index.ts';
import { DAY } from './accounts/tools.ts';
import { answered } from './reports/tools.ts';

const STAYS = { outcome: 'unfounded', answer: 'Проверихме и не открихме грешка.' } as const;
const SETTLED = { outcome: 'corrected', answer: 'Поправихме мястото на снимката.' } as const;
const WHY = 'Показва човек, на когото някой прави зло.';

it('everything that we do with the archive is counted in the year in which we do it', async () => {
  const all = await answered({ kind: 'mistake' }, STAYS);
  const { database, ana, iva, boyan, item, tools, object, reply } = all;
  await object();
  await reply(SETTLED);
  await all.takeDown(iva, item);
  await all.take(ana, item);
  await all.remove(ana, item);
  const other = await all.waiting();
  await sealItem(await iva.now(), { item: other, explanation: WHY }, tools);
  const why = { ground: 'rules', cause: 'team', explanation: WHY, days: 3 } as const;
  await suspend(await ana.now(), boyan.id, why, tools);

  const { rows } = await database.admin.query<{ name: string }>(
    'SELECT name FROM yearly_figure WHERE year = 2027 AND count = 1 ORDER BY name',
  );
  expect(rows.map(({ name }) => name)).toEqual([
    ...['answer.unfounded', 'answered.day', 'objection', 'objection.upheld', 'removal'],
    ...['report.mistake', 'seal', 'suspension.rules', 'takedown.law', 'takedown.report'],
  ]);

  // Nobody reads them before the year is over.
  const { admin } = database;
  await admin.query('UPDATE yearly_figure SET year = year + 100');
  expect(await listFigures(database)).toEqual([]);
  await admin.query('ALTER TABLE yearly_figure DROP CONSTRAINT yearly_figure_is_of_our_time');
  await admin.query('UPDATE yearly_figure SET year = year - 120');
  expect(await listFigures(database)).toMatchObject([
    { year: 2007, figures: { 'report.mistake': 1, seal: 1 } },
  ]);
});

it('an answer that stays the same after an objection is not counted as a change', async () => {
  const { database, clock, object, reply } = await answered({ kind: 'mistake' }, STAYS);
  clock.advance(DAY);
  await object();
  await reply(STAYS);
  const { rows } = await database.admin.query(
    "SELECT name FROM yearly_figure WHERE name LIKE 'objection%'",
  );
  expect(rows).toEqual([{ name: 'objection' }]);
});
