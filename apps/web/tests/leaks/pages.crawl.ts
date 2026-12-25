import { readFile } from 'node:fs/promises';
import { API } from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { routing } from '../../src/i18n/routing.ts';
import { needlesOf, seenIn, unmatched } from './crawler.ts';
import { KINDS, owner, startSite, viewer, type Viewer } from './site.ts';

const PORT = 3105;
const ROUTES = new URL('../../.next/app-path-routes-manifest.json', import.meta.url);

/** For addresses with a changing part. A new one fails until it has an example here. */
const EXAMPLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '/oblast/[slug]': { slug: 'gabrovo' },
  '/oblast/[slug]/[municipality]': { slug: 'gabrovo', municipality: 'tryavna' },
  '/zemya/[slug]': { slug: 'makedoniya' },
  '/zemya/[slug]/[municipality]': { slug: 'makedoniya', municipality: 'kostur' },
  '/grad/[settlement]': { settlement: 'tryavna-11' },
  '/selo/[settlement]': { settlement: 'zagorichani-10001' },
};
/** Drawn for us, and only there on the test site. */
const NOT_THERE = ['/missing', '/obraztsi'];
/** Next.js shows these in place of a page. They have no address. */
const IN_PLACE_OF_A_PAGE = ['/_global-error', '/_not-found'];

async function routes(): Promise<string[]> {
  const manifest = JSON.parse(await readFile(ROUTES, 'utf8')) as Readonly<Record<string, string>>;
  return [...new Set(Object.values(manifest))];
}

/** Where the page in this folder stands in each language, with an example for each changing part. */
function addressesOf(folder: string): string[] {
  const page = folder.replace('/[locale]', '') || '/';
  const names = Object.entries(routing.pathnames).find(([path]) => path === page)?.[1] ?? page;
  return routing.locales.map((locale) => {
    const path = typeof names === 'string' ? names : names[locale];
    const language = locale === routing.defaultLocale ? '' : `/${locale}`;
    const address = path.replaceAll(/\[(\w+)\]/gu, (part, name: string) => {
      return EXAMPLES[page]?.[name] ?? part;
    });
    return `${language}${address}`.replace(/(?<=.)\/$/u, '');
  });
}

const isNotThere = (folder: string) =>
  NOT_THERE.some((page) => `${folder}/`.startsWith(`/[locale]${page}/`));

/** The addresses that stand in a page for its script. */
const askedBy = (html: string) =>
  new Set([...html.matchAll(/\/api\/v\d+\/[\w/{}-]+/gu)].map(([address]) => address));

it('has a contract for every address of the API, and an address for every contract', async () => {
  const api = (await routes()).filter((route) => route.startsWith('/api/'));
  const contracts = API.map(({ path }) => path.replaceAll(/\{(\w+)\}/gu, '[$1]'));
  expect(unmatched(api, [...new Set(contracts)])).toEqual([]);
});

/** What is about somebody comes only from the API, so nothing in a page or a file may depend on who asks. */
it('gives everybody the same pages and files, with nothing about anybody', async () => {
  const database = await testDatabase({ maxConnections: 10 });
  await plantAreas(database);
  const site = await startSite(database, PORT);
  const her = await owner(database);
  const needles = needlesOf(her.whose);
  const viewers: [string, Viewer][] = [['the owner', her]];
  for (const kind of Object.keys(KINDS)) viewers.push([kind, await viewer(database, kind)]);
  viewers.push(['the owner, once more', her]); // Whoever asked before may have left something behind.
  const problems: string[] = [];

  const look = async (
    address: string,
    status: number,
    extra?: Readonly<Record<string, string>>,
  ) => {
    let first: string | undefined;
    for (const [who, { headers }] of viewers) {
      const answer = await fetch(`${site}${address}`, {
        headers: { ...headers, ...extra },
        redirect: 'manual',
      });
      const text = await answer.text();
      first ??= text;
      if (answer.status !== status) problems.push(`${address} answers ${String(answer.status)}`);
      if (text !== first) problems.push(`${address} is different for ${who}`);
      problems.push(...seenIn(text, needles, '').map((it) => `${address} shows ${who} "${it}"`));
    }
    return first ?? '';
  };

  for (const route of (await routes()).filter((one) => !one.startsWith('/api/'))) {
    if (IN_PLACE_OF_A_PAGE.includes(route)) continue;
    if (!route.startsWith('/[locale]')) {
      await look(route, 200);
      continue;
    }
    for (const address of addressesOf(route)) {
      const status = isNotThere(route) ? 404 : 200;
      const html = await look(address, status);
      // What the browser asks for when somebody comes from another page: the data of the server components.
      await look(`${address}?_rsc`, status, { rsc: '1' });
      const unknown = [...askedBy(html)].filter((path) => !API.some((one) => one.path === path));
      problems.push(...unknown.map((path) => `${address} asks ${path}, which has no contract`));
    }
  }
  expect(problems).toEqual([]);
});
