import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Measure, Pages } from './measure.ts';
import { alarming, judge, type Night } from './speed.ts';

const RUNS = 5;
const SECONDS = 10;
const NIGHTS_KEPT = 90;

export interface NightOptions {
  readonly site: string;
  readonly pages: Pages;
  /** As in an order. */
  readonly session?: string | undefined;
  readonly measure: Measure;
  /** File with what earlier nights found. */
  readonly history: string;
  readonly commit: string;
  readonly now: Date;
  readonly print: (line: string) => void;
}

/** Measures the site, writes down the result, and returns the process exit code: 1 is the alarm. */
export async function measureNight(options: NightOptions): Promise<0 | 1> {
  const { site, pages, session, measure, history, commit, now, print } = options;
  await proveThatSlownessIsNoticed(pages, measure);
  // The first visits after a start are slow, and nobody is meant to judge them.
  await measure({ site, pages, session, seconds: 5 });
  const runs = [];
  for (let run = 0; run < RUNS; run += 1)
    runs.push(await measure({ site, pages, session, seconds: SECONDS }));

  // The flag makes the file when it is missing: the first night has nothing to look back at.
  const earlier = JSON.parse(
    readFileSync(history, { encoding: 'utf8', flag: 'a+' }) || '[]',
  ) as Night[];
  const before = earlier.at(-1);
  const tonight: Night = { date: now.toISOString(), commit, ...judge(pages, runs) };
  writeFileSync(history, JSON.stringify([...earlier, tonight].slice(-NIGHTS_KEPT)));

  print(before ? `The night before was ${before.date}.` : 'There is no night to compare with.');
  const alarms = alarming(tonight, before);
  for (const [page, { limit }] of Object.entries(pages)) {
    const verdict = alarms.includes(page)
      ? 'ALARM: slow for the second night'
      : tonight.slow.includes(page)
        ? 'slow, wait for the next night'
        : 'ok';
    const [took, last] = [tonight, before].map((night) => night?.milliseconds[page]?.toFixed(0));
    print(`${page.padEnd(12)} ${took} ms, limit ${limit}, last ${last ?? '-'}  ${verdict}`);
  }
  return alarms.length > 0 ? 1 : 0;
}

/** Plants a fault every night: a site that is a little too slow on every page. */
async function proveThatSlownessIsNoticed(pages: Pages, measure: Measure): Promise<void> {
  const byAddress = new Map(Object.values(pages).map((page) => [page.address, page]));
  const server = createServer(({ url = '' }, response) => {
    const { limit = 0, status = 200 } = byAddress.get(url) ?? {};
    setTimeout(() => response.writeHead(status).end(), limit * 1.2);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const answers = await measure({ site: `http://127.0.0.1:${port}`, pages, seconds: 3 });
    const missed = Object.keys(pages).filter(
      (page) => !judge(pages, [answers]).slow.includes(page),
    );
    if (missed.length > 0) {
      throw new Error(`Nobody noticed that these pages were made slow: ${missed.join(', ')}.`);
    }
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
