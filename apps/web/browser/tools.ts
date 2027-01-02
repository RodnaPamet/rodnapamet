import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  type ConsoleMessage,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test';
import budgets from '../../../budgets.json' with { type: 'json' };
import { area, open } from './site.ts';

const PLAIN = [
  [/\/red-[^/]+\.webp$/u, '#cf2411'],
  [/\/green-[^/]+\.webp$/u, '#1a6b2a'],
  [/\/paper-[^/]+\.webp$/u, '#e3c57d'],
] as const;

/** Woven cloth makes a picture ten times larger, so only one picture of each browser shows it. */
export async function usePlainCloth(page: Page): Promise<void> {
  for (const [cloth, colour] of PLAIN) {
    await page.route(cloth, (route) =>
      route.fulfill({ contentType: 'image/svg+xml', body: area(100, 100, colour) }),
    );
  }
}

/** Compares the whole page with the picture that was approved (rule R11). */
export async function expectApprovedLook(page: Page, name: string): Promise<void> {
  // The server writes this year, and the picture must not change with it.
  await page.getByText(/2022-\d{4}/u).evaluate((line) => {
    line.innerHTML = line.innerHTML.replace(/2022-\d{4}/u, '2022-2026');
  });
  // The controls of a film differ from day to day.
  await page.locator('video').evaluateAll((films) => {
    for (const film of films) film.style.visibility = 'hidden';
  });
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
}

/** What stands in the way of people who can not see, hear or use a mouse, one line each. */
export async function obstacles(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.flatMap(({ id, impact, help, nodes }) =>
    nodes.map(({ html }) => `${id} (${impact ?? 'unknown'}): ${help}: ${html}`),
  );
}

/** Two ways in which text of a stranger becomes a script when a page fails to write it safely. */
const RUN = 'globalThis.planted = (globalThis.planted ?? 0) + 1';
const PLANTED = `<script>${RUN}</script><img src="/no-such-picture" alt="" onerror="${RUN}">`;

/** Opens a page with the planted scripts in it, and says how many of them ran. */
export async function plant(page: Page, address: string, without?: string): Promise<unknown> {
  // The browser writes Cyrillic letters in an address in another way, as `href` does.
  const { href } = new URL(address, 'http://any.test');
  const asked = href.replace('http://any.test', '').replace(/#.*/u, '');
  await page.route(asked, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('</body>', `${PLANTED}</body>`);
    const headers = Object.entries(response.headers()).filter(([name]) => name !== without);
    await route.fulfill({ response, body, headers: Object.fromEntries(headers) });
  });
  await open(page, address);
  return page.evaluate('globalThis.planted ?? 0');
}

/** Opens a page with planted scripts. It must run its own ones, and nothing else. */
export async function expectOnlyOwnScripts(page: Page, address: string): Promise<void> {
  const refused: string[] = [];
  const note = (message: ConsoleMessage) => {
    const text = message.text();
    if (text.includes('Content Security Policy')) refused.push(text);
  };
  page.on('console', note);
  expect(await plant(page, address)).toBe(0);
  page.off('console', note);
  // Both planted ones. Any more would be something that the page itself needs.
  expect(refused).toHaveLength(2);
}

type Sizes = Readonly<Record<string, number>>;

/**
 * Counts what the page downloads from now on, in thousands of bytes of each kind. Call the answer
 * when the page is complete. Photographs are left out: these tests replace them.
 */
export function countDownloads(page: Page): () => Promise<Sizes> {
  const downloads: Promise<{ kind: string; size: number }>[] = [];
  const count = (request: Request) => {
    if (request.url().includes('/_next/image?')) return;
    downloads.push(
      request
        .sizes()
        .then(({ responseBodySize: size }) => ({ kind: request.resourceType(), size })),
    );
  };
  page.on('requestfinished', count);
  return async () => {
    await page.waitForLoadState('networkidle');
    // The size of a later one would still be asked for when the test closes the page, and fail it.
    page.off('requestfinished', count);
    const total: Record<string, number> = {};
    for (const { kind, size } of await Promise.all(downloads)) {
      total[kind] = (total[kind] ?? 0) + size / 1000;
    }
    return total;
  };
}

/** The page with the most places, and so with the heaviest map. */
export const FULLEST_MAP = '/zemya/makedoniya';

/** Opens the large map of the page and waits until it is drawn. */
export async function openMap(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Отвори картата' }).click();
  await expect(page.getByRole('button', { name: 'По-близо' })).toBeEnabled();
  return page.getByRole('dialog');
}

/** Call the answer to wait until every request is answered and none follows. */
export function atRest(page: Page): () => Promise<void> {
  const waiting = new Set<Request>();
  let since = Date.now();
  const end = (request: Request) => {
    waiting.delete(request);
    since = Date.now();
  };
  page.on('request', (request) => waiting.add(request));
  page.on('requestfinished', end);
  page.on('requestfailed', end);
  return () => expect.poll(() => waiting.size === 0 && Date.now() - since > 300).toBe(true);
}

/** How often one picture of the map asks the graphics card to draw something. */
const DRAWINGS = 'drawings';

/** Compares downloads with the budget of their type of page, or of the large map (rule R9). */
export function overBudget(type: keyof typeof budgets, downloads: Sizes): string[] {
  const budget: Sizes = budgets[type];
  const kinds = new Set([...Object.keys(budget), ...Object.keys(downloads)]);
  return [...kinds].flatMap((kind) => {
    const size = downloads[kind];
    // A page without styles or scripts has not been measured. It has failed to load.
    if (size === undefined) return [`${kind}: nothing was downloaded`];
    const most = budget[kind] ?? 0;
    const unit = kind === DRAWINGS ? '' : ' kB';
    return size > most
      ? [`${kind}: ${size.toFixed(1)}${unit}, and ${most}${unit} is the most`]
      : [];
  });
}

/**
 * Text that nobody can read whole: it stands beyond the edge of the window, or a box around it cuts
 * it off. "width" is asked for because a phone makes its window wider when a page does not fit.
 */
export async function unreadable(page: Page, width: number): Promise<string[]> {
  return page.evaluate((width) => {
    const cuts = (overflow: string) => overflow === 'hidden' || overflow === 'clip';
    const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll';

    /** Where it is cut, or nothing. "line" is one line of the text, without the air around it. */
    function edgeThatCuts(line: DOMRect, text: Element): string | undefined {
      const air = line.height / 4;
      for (let box: Element | null = text; box; box = box.parentElement) {
        const { overflowX, overflowY, position } = getComputedStyle(box);
        const edge = box.getBoundingClientRect();
        if (cuts(overflowX) && (line.left < edge.left - 1 || line.right > edge.right + 1))
          return box.tagName;
        if (cuts(overflowY) && (line.top + air < edge.top || line.bottom - air > edge.bottom))
          return box.tagName;
        // Whoever wants to read the rest of it can scroll there.
        if (scrolls(overflowX)) return undefined;
        if (position === 'fixed') break;
      }
      return line.left < -1 || line.right > width + 1 ? 'the window' : undefined;
    }

    const found = new Set<string>();
    const { scrollWidth } = document.documentElement;
    if (scrollWidth > width) found.add(`the page scrolls sideways, it is ${scrollWidth} wide`);
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (texts.nextNode()) {
      const { currentNode: text } = texts;
      const parent = text.parentElement;
      if (!parent?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        const edge = line.width > 0 && edgeThatCuts(line, parent);
        if (edge) found.add(`${edge} cuts "${text.nodeValue?.trim().slice(0, 40)}"`);
      }
    }
    return [...found];
  }, width);
}

/** Answers in the place of our server, which has no database here, and keeps what it was asked. */
export async function answer(
  page: Page,
  method: string,
  path: string,
  status: number,
  body: object = {},
) {
  const asked: Request[] = [];
  await page.route(`/api/v1${path}`, async (route, request) => {
    if (request.method() !== method) return route.fallback();
    asked.push(request);
    return route.fulfill({ status, json: body });
  });
  return asked;
}
