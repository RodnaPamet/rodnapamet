import { readFile } from 'node:fs/promises';
import { API } from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES as ITEMS, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { routing } from '../../src/i18n/routing.ts';
import { indexExamples } from '../example-items.ts';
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
  '/arhiv/[item]': { item: ITEMS.photo },
};
/** What the browser asks for when somebody comes from another page, or is about to: no page, only its data. */
const DATA: readonly Readonly<Record<string, string>>[] = [
  { rsc: '1' },
  { rsc: '1', 'next-router-prefetch': '1' },
  { rsc: '1', 'next-router-prefetch': '1', 'next-router-segment-prefetch': '/_tree' },
];
/** The files in which Next.js keeps a page, in case somebody asks for one of them. */
const FILES = ['.rsc', '.html', '.segments/_tree.segment.rsc', '.segments/_full.segment.rsc'];
/** Every way to ask for one page: what stands after its address, and what comes with the question. */
const FORMS: readonly (readonly [end: string, extra?: Readonly<Record<string, string>>])[] = [
  [''],
  ...DATA.map((extra) => ['', extra] as const),
  ...FILES.map((end) => [end] as const),
];
/** Nobody has brought anything with this number. */
const NEVER = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5aff';
/** What the page of the example says about it. */
const OF_THE_ITEM = ['баба Донка', 'долната махала', 'леля Стана', '3 март 1911'];
/** What the page of its town says. */
const IN_THE_TOWN = ['Тук се пазят 3 спомена.', 'Сватбата на баба Донка'];
/** Two speak in the recording, and only one of them has agreed to her name. */
const OF_THE_TALK = ['Ганка Примерова', 'от област Габрово'];
const NOT_OF_THE_TALK = ['Стоян', 'Тайнев'];
/** The site shows the first two in place of another page, and the last only on the test site. */
const NOT_THERE = ['/missing', '/closed', '/obraztsi'];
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

const CONTRACTS = API.map(
  ({ path }) => new RegExp(`^${path.replaceAll(/\{\w+\}/gu, '[^/]+')}$`, 'u'),
);
/** The addresses that stand in a page for its script. */
const askedBy = (html: string) =>
  new Set([...html.matchAll(/\/api\/v\d+\/[\w/{}-]+/gu)].map(([address]) => address));

it('has a contract for every address of the API, and an address for every contract', async () => {
  const api = (await routes()).filter((route) => route.startsWith('/api/'));
  const contracts = API.map(({ path }) => path.replaceAll(/\{(\w+)\}/gu, '[$1]'));
  expect(unmatched(api, [...new Set(contracts)])).toEqual([]);
});

/** Pages are made anew after a while, and then Next.js may write some of what stands in the head in another order. */
const inOneOrder = (html: string) =>
  html.replaceAll(/(?:<meta [^>]*>)+/gu, (all) =>
    all
      .split(/(?=<meta )/u)
      .toSorted()
      .join(''),
  );

/** What is about somebody comes only from the API, so nothing in a page or a file may depend on who asks. */
it('gives everybody the same pages and files, with nothing about anybody', async () => {
  const database = await testDatabase({ maxConnections: 10 });
  await plantAreas(database);
  await plantExamples(database.admin, '11');
  const site = await startSite(database, PORT);
  const her = await owner(database);
  await indexExamples(database);
  // Even if the search believed that everything is from this town, its page shows only what is published.
  await database.admin.query(`UPDATE archive_entry SET facets = facets || ARRAY['place:11']`);
  let needles = [...(her.whose.written ?? []), ...needlesOf(her.whose)];
  const viewers: [string, Viewer][] = [['the owner', her]];
  for (const kind of Object.keys(KINDS)) viewers.push([kind, await viewer(database, kind)]);
  viewers.push(['the owner, once more', her]); // Whoever asked before may have left something behind.
  const problems: string[] = [];

  const look = async (
    address: string,
    status: number | 'any',
    extra?: Readonly<Record<string, string>>,
  ) => {
    let first: string | undefined;
    for (const [who, { headers }] of viewers) {
      const answer = await fetch(`${site}${address}`, {
        headers: { ...headers, ...extra },
        // Next.js sends whoever asks for data to the same address with a number for these headers.
        redirect: extra ? 'follow' : 'manual',
      });
      const text = `${String(answer.status)} ${inOneOrder(await answer.text())}`;
      first ??= text;
      if (![answer.status, 'any'].includes(status)) {
        problems.push(`${address} answers ${String(answer.status)}`);
      }
      if (text !== first) problems.push(`${address} is different for ${who}`);
      problems.push(
        ...seenIn(text, needles, address).map((it) => `${address} shows ${who} "${it}"`),
      );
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
      const html = await look(address, isNotThere(route) ? 404 : 200);
      // The outline of a page that is not there is still an answer: it says only that nothing is there.
      for (const extra of DATA) await look(address, isNotThere(route) ? 'any' : 200, extra);
      const unknown = [...askedBy(html)].filter((path) => !CONTRACTS.some((one) => one.test(path)));
      problems.push(...unknown.map((path) => `${address} asks ${path}, which has no contract`));
    }
  }

  const [shown = ''] = addressesOf('/[locale]/arhiv/[item]');
  expect(seenIn(await look(shown, 200), OF_THE_ITEM, '')).toEqual(OF_THE_ITEM);
  const [town = ''] = addressesOf('/[locale]/grad/[settlement]');
  expect(seenIn(await look(town, 200), IN_THE_TOWN, '')).toEqual(IN_THE_TOWN);
  const talk = shown.replace(ITEMS.photo, ITEMS.talk);
  expect(seenIn(await look(talk, 200), OF_THE_TALK, '')).toEqual(OF_THE_TALK);
  for (const [end, extra] of FORMS) {
    expect(seenIn(await look(talk + end, 'any', extra), NOT_OF_THE_TALK, '')).toEqual([]);
  }

  // An item that only its owner may see answers like one that never was, also to the owner. So does
  // one that is hidden after everybody has seen it, although its page still lies ready.
  await database.admin.query(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, [
    ITEMS.photo,
  ]);
  needles = [...needles, ...OF_THE_ITEM];
  for (const address of addressesOf('/[locale]/arhiv/[item]')) {
    await look(address, 404);
    for (const [end, extra] of FORMS) {
      const form = `${address}${end} ${JSON.stringify(extra ?? {})}`;
      const answerFor = (item: string) =>
        look(address.replace(ITEMS.photo, item) + end, 'any', extra);
      const never = await answerFor(NEVER);
      if ((await answerFor(ITEMS.photo)) !== never)
        problems.push(`${form} shows that it was there`);
      if ((await answerFor(her.whose.rows['archive_item'] ?? '')) !== never) {
        problems.push(`${form} shows that something waits`);
      }
    }
  }
  expect(problems).toEqual([]);
});
