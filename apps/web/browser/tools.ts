import AxeBuilder from '@axe-core/playwright';
import { expect, type ConsoleMessage, type Page } from '@playwright/test';
import budgets from '../../../budgets.json' with { type: 'json' };
import { area, open, type PageType } from './site.ts';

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
  await page.route(address, async (route) => {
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
  page.on('requestfinished', (request) => {
    if (request.url().includes('/_next/image?')) return;
    downloads.push(
      request
        .sizes()
        .then(({ responseBodySize: size }) => ({ kind: request.resourceType(), size })),
    );
  });
  return async () => {
    await page.waitForLoadState('networkidle');
    const total: Record<string, number> = {};
    for (const { kind, size } of await Promise.all(downloads)) {
      total[kind] = (total[kind] ?? 0) + size / 1000;
    }
    return total;
  };
}

/** Compares downloads with the budget of their type of page (rule R9). */
export function overBudget(type: PageType, downloads: Sizes): string[] {
  const budget: Sizes = budgets[type];
  const kinds = new Set([...Object.keys(budget), ...Object.keys(downloads)]);
  return [...kinds].flatMap((kind) => {
    const size = downloads[kind];
    // A page without styles or scripts has not been measured. It has failed to load.
    if (size === undefined) return [`${kind}: nothing was downloaded`];
    const most = budget[kind] ?? 0;
    return size > most ? [`${kind}: ${size.toFixed(1)} kB, and ${most} kB is the most`] : [];
  });
}
