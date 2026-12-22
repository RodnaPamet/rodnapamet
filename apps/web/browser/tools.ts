import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import budgets from '../../../budgets.json' with { type: 'json' };
import { area, type PageType } from './site.ts';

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
export async function expectApprovedLook(page: Page, type: PageType): Promise<void> {
  // The server writes this year, and the picture must not change with it.
  await page.getByText(/2022-\d{4}/u).evaluate((line) => {
    line.innerHTML = line.innerHTML.replace(/2022-\d{4}/u, '2022-2026');
  });
  // The controls of a film differ from day to day.
  await page.locator('video').evaluateAll((films) => {
    for (const film of films) film.style.visibility = 'hidden';
  });
  await expect(page).toHaveScreenshot(`${type}.png`, { fullPage: true });
}

/** What stands in the way of people who can not see, hear or use a mouse, one line each. */
export async function obstacles(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.flatMap(({ id, impact, help, nodes }) =>
    nodes.map(({ html }) => `${id} (${impact ?? 'unknown'}): ${help}: ${html}`),
  );
}

/** Collects what the browser refuses from now on because of the content policy. */
export function watchRefusals(page: Page): string[] {
  const refused: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) refused.push(message.text());
  });
  return refused;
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
