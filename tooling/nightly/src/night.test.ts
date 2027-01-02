import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Answers, Measure, Pages } from './measure.ts';
import { measureNight } from './night.ts';
import type { Night } from './speed.ts';

const PAGES: Pages = {
  home: { address: '/', perSecond: 1, limit: 40 },
  lost: { address: '/lost', status: 404, perSecond: 1, limit: 20 },
};
const SITE = 'http://site.invalid';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'night-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

/** Visits the planted slow site for real, and invents answers for the site itself. */
const measuring =
  (home: number): Measure =>
  async ({ site, pages }) => {
    const answers = new Map<string, Answers[string]>();
    const visits = Object.entries(pages).map(async ([page, { address, status = 200 }]) => {
      if (site === SITE) return answers.set(page, answer(page === 'home' ? home : 5));
      const start = performance.now();
      const response = await fetch(site + address);
      expect(response.status).toBe(status);
      return answers.set(page, answer(performance.now() - start));
    });
    await Promise.all(visits);
    return Object.fromEntries(answers);
  };
const answer = (milliseconds: number) => ({ milliseconds, right: 1, wrong: 0 });

async function spendNight(measure: Measure, date = '2027-01-01') {
  const lines: string[] = [];
  const history = path.join(folder, 'history.json');
  const code = await measureNight({
    site: SITE,
    pages: PAGES,
    session: 'a session',
    measure,
    history,
    commit: 'abc1234',
    now: new Date(date),
    print: (line) => lines.push(line),
  });
  const nights = JSON.parse(readFileSync(history, 'utf8')) as Night[];
  return { code, nights, output: lines.join('\n') };
}

it('lets a member visit what only members may', async () => {
  const sessions: unknown[] = [];
  await spendNight((order) => {
    if (order.site === SITE) sessions.push(order.session);
    return measuring(12)(order);
  });
  expect(new Set(sessions)).toEqual(new Set(['a session']));
});

it('is content with a quick site and remembers how quick it was', async () => {
  const { code, nights, output } = await spendNight(measuring(12));
  expect(code).toBe(0);
  expect(nights).toEqual([
    {
      date: '2027-01-01T00:00:00.000Z',
      commit: 'abc1234',
      milliseconds: { home: 12, lost: 5 },
      slow: [],
    },
  ]);
  expect(output).toContain('no night to compare with');
  expect(output).toMatch(/home +12 ms, limit 40, last - +ok/u);
});

it('raises the alarm only after the second slow night in a row', async () => {
  const first = await spendNight(measuring(41), '2027-01-01');
  expect(first.code).toBe(0);
  expect(first.output).toMatch(/home .* wait for the next night/u);

  const second = await spendNight(measuring(50), '2027-01-02');
  expect(second.code).toBe(1);
  expect(second.output).toMatch(/home +50 ms, limit 40, last 41 +ALARM/u);

  const repaired = await spendNight(measuring(10), '2027-01-03');
  expect(repaired.code).toBe(0);
  expect((await spendNight(measuring(41), '2027-01-04')).code).toBe(0);
});

it('fails when nobody notices the site that was made slow on purpose', async () => {
  const blind: Measure = () => Promise.resolve({ home: answer(1), lost: answer(1) });
  await expect(spendNight(blind)).rejects.toThrow('made slow: home, lost.');
});
