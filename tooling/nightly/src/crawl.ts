import { setTimeout as pause } from 'node:timers/promises';

export interface Crawl {
  readonly site: string;
  readonly perSecond: number;
  /** One of our servers answers no more than this many visitors at the same time. */
  readonly atOnce: number;
  /** A list with fewer addresses than this is not that of the whole site. */
  readonly fewest: number;
  /** Of a site that only shows itself to those who know it. */
  readonly password?: string | undefined;
  readonly print: (line: string) => void;
}

type Ask = (address: string) => Promise<Response>;

/** Nobody waits longer than this for a page. */
const PATIENCE = 10_000;
const MOST_PRINTED = 20;

/**
 * Visits every page that the site names to search engines, so many each second. The site holds if each
 * answers as itself and none of them has to wait until others are done. Gives the exit code.
 */
export async function crawl(plan: Crawl): Promise<number> {
  const { site, perSecond, atOnce, fewest, password, print } = plan;
  const ask: Ask = (address) =>
    fetch(new URL(address, site), {
      headers: password ? { authorization: `Basic ${btoa(`crawl:${password}`)}` } : {},
      redirect: 'manual',
      signal: AbortSignal.timeout(PATIENCE),
    });
  const addresses = await addressesOf(ask);
  if (addresses.length < fewest) {
    throw new Error(`The site names ${addresses.length} pages, but it has at least ${fewest}.`);
  }
  const wrong: string[] = [];
  const times: number[] = [];
  const underway = new Set<Promise<void>>();
  const start = performance.now();
  for (const [index, address] of addresses.entries()) {
    await pause(Math.max(0, start + (index * 1000) / perSecond - performance.now()));
    if (underway.size >= atOnce) await Promise.race(underway);
    const visit = visitTo(ask, address).then(({ problem, milliseconds }) => {
      underway.delete(visit);
      times.push(milliseconds);
      if (problem) wrong.push(`${decodeURI(address)}: ${problem}`);
    });
    underway.add(visit);
  }
  // The last visits begin late if the site did not finish the earlier ones in time.
  const reached = (addresses.length * 1000) / (performance.now() - start);
  await Promise.all(underway);

  times.sort((one, other) => one - other);
  const usual = times[Math.floor(times.length * 0.95)] ?? 0;
  print(`${addresses.length} pages, ${reached.toFixed(1)} a second.`);
  print(`95 of 100 were there within ${usual.toFixed(0)} ms.`);
  for (const line of wrong.slice(0, MOST_PRINTED)) print(line);
  if (wrong.length > 0) print(`Wrong: ${wrong.length} of ${addresses.length} pages.`);
  const isTooSlow = reached < perSecond * 0.95;
  if (isTooSlow) print(`The site cannot keep up with ${perSecond} pages a second.`);
  return isTooSlow || wrong.length > 0 ? 1 : 0;
}

/** The list has the addresses of the real site, wherever the one that is asked runs. */
async function addressesOf(ask: Ask): Promise<string[]> {
  const answer = await ask('/sitemap.xml');
  if (!answer.ok) throw new Error(`The list of pages answers with ${answer.status}.`);
  const list = await answer.text();
  return Array.from(list.matchAll(/<loc>([^<]*)<\/loc>/gu), ([, address = '']) => pathOf(address));
}

const pathOf = (address: string) => new URL(address).pathname;

async function visitTo(ask: Ask, address: string) {
  const start = performance.now();
  const problem = await problemOf(ask, address).catch(String);
  return { problem, milliseconds: performance.now() - start };
}

/** A page names its own address, so one that shows another place cannot pass for this one. */
async function problemOf(ask: Ask, address: string): Promise<string | undefined> {
  const answer = await ask(address);
  const page = await answer.text();
  if (answer.status !== 200) return `answers with ${answer.status}`;
  const [, named] = /<link rel="canonical" href="([^"]*)"/u.exec(page) ?? [];
  if (named === undefined) return 'does not say which page it is';
  return pathOf(named) === address ? undefined : `is the page ${decodeURI(pathOf(named))}`;
}
