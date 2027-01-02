import { nodeFs as fs } from 'next/dist/server/lib/node-fs-methods.js';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PageCache from '../cache-handler.ts';
import { hashOf, POLICY } from '../src/http/page-scripts.ts';

/** Next keeps the names of the kinds to itself, so TypeScript can not compare this one. */
const PAGE = { kind: 'APP_PAGE', isFallback: false } as unknown as Parameters<PageCache['get']>[1];

const KEPT = { isFallback: false, isRoutePPREnabled: false } as Parameters<PageCache['set']>[2];

const MEMORY = 1_000_000;

/** What "next build" leaves behind, with two pages. */
let build: string;

beforeEach(() => {
  build = mkdtempSync(path.join(tmpdir(), 'rodnapamet-build-'));
  const pages = path.join(build, 'app/bg');
  mkdirSync(pages, { recursive: true });
  for (const [name, headers] of [
    ['veruyu', { 'x-made': 'before' }],
    ['missing', undefined],
    ['closed', undefined],
  ] as const) {
    writeFileSync(path.join(pages, `${name}.html`), `<script>${name}()</script>`);
    writeFileSync(path.join(pages, `${name}.rsc`), '');
    writeFileSync(path.join(pages, `${name}.meta`), JSON.stringify({ headers }));
  }
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(build, { recursive: true });
});

function newCache(maxMemoryCacheSize = 0) {
  const settings = { fs, serverDistDir: build, revalidatedTags: [], _requestHeaders: {} };
  return new PageCache({ ...settings, dev: false, flushToDisk: true, maxMemoryCacheSize });
}

async function pageAt(address: string, cache = newCache()) {
  const found = await cache.get(address, PAGE);
  const page = found?.value;
  if (!page || !('html' in page)) return undefined;
  const { headers, status } = page;
  return { headers, status };
}

it('gives every page the names of its own scripts', async () => {
  const policy = `script-src 'self' ${hashOf('veruyu()')}`;
  expect(await pageAt('/bg/veruyu')).toEqual({
    headers: { 'x-made': 'before', [POLICY]: policy },
    status: undefined,
  });
});

it.each([
  ['there is no page', '/bg/missing', 404],
  ['the site is closed', '/bg/closed', 503],
])('says it where %s, also from memory', async (_, address, status) => {
  const cache = newCache(MEMORY);
  const first = await pageAt(address, cache);
  expect(first).toMatchObject({ status });
  rmSync(path.join(build, 'app'), { recursive: true });
  expect(await pageAt(address, cache)).toEqual(first);
});

it('names the scripts of a page that is made on its first visit, and leaves the disk alone', async () => {
  const cache = newCache(MEMORY);
  const files = readdirSync(build, { recursive: true });
  const made = {
    kind: 'APP_PAGE',
    html: '<script>vidin()</script>',
    headers: { 'x-made': 'now' },
  } as unknown as { headers: Record<string, string> } & Parameters<PageCache['set']>[1];
  await cache.set('/bg/oblast/vidin', made, KEPT);
  const headers = { 'x-made': 'now', [POLICY]: `script-src 'self' ${hashOf('vidin()')}` };
  // The first visitor gets this very page, and the next one what the memory holds.
  expect(made.headers).toEqual(headers);
  expect(await pageAt('/bg/oblast/vidin', cache)).toEqual({ headers, status: undefined });
  expect(readdirSync(build, { recursive: true })).toEqual(files);
});

it.each([
  ['something in the archive', '/bg/arhiv/0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80'],
  ['a village', '/bg/selo/belitsa-12'],
  ['a town', '/en/grad/tryavna-11'],
])('forgets the page of %s after a minute, but no other page', async (_, item) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const cache = newCache(MEMORY);
  const page = () =>
    ({ kind: 'APP_PAGE', html: '', headers: {} }) as unknown as Parameters<PageCache['set']>[1];
  await cache.set(item, page(), KEPT);
  await cache.set('/bg/oblast/vidin', page(), KEPT);
  // Next takes this from another clock than ours.
  const made = (await cache.get(item, PAGE))?.lastModified ?? 0;
  vi.setSystemTime(made + 60_000);
  expect(await pageAt(item, cache)).toBeDefined();
  vi.setSystemTime(made + 60_001);
  expect(await pageAt(item, cache)).toBeUndefined();
  expect(await pageAt('/bg/oblast/vidin', cache)).toBeDefined();
});

it('has nothing to say about a page that was never made', async () => {
  expect(await pageAt('/bg/unknown')).toBeUndefined();
});
