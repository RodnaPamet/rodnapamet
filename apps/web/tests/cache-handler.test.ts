import { nodeFs as fs } from 'next/dist/server/lib/node-fs-methods.js';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import PageCache from '../cache-handler.ts';
import { hashOf, POLICY } from '../src/http/page-scripts.ts';

/** Next keeps the names of the kinds to itself, so TypeScript can not compare this one. */
const PAGE = { kind: 'APP_PAGE', isFallback: false } as unknown as Parameters<PageCache['get']>[1];

/** What "next build" leaves behind, with two pages. */
let build: string;

beforeEach(() => {
  build = mkdtempSync(path.join(tmpdir(), 'rodnapamet-build-'));
  const pages = path.join(build, 'app/bg');
  mkdirSync(pages, { recursive: true });
  for (const [name, headers] of [
    ['veruyu', { 'x-made': 'before' }],
    ['missing', undefined],
  ] as const) {
    writeFileSync(path.join(pages, `${name}.html`), `<script>${name}()</script>`);
    writeFileSync(path.join(pages, `${name}.rsc`), '');
    writeFileSync(path.join(pages, `${name}.meta`), JSON.stringify({ headers }));
  }
});

afterEach(() => {
  rmSync(build, { recursive: true });
});

async function pageAt(address: string, maxMemoryCacheSize = 0) {
  const settings = { fs, serverDistDir: build, revalidatedTags: [], _requestHeaders: {} };
  const cache = new PageCache({ ...settings, dev: false, flushToDisk: false, maxMemoryCacheSize });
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

it('answers with 404 where there is no page, also from memory', async () => {
  const MEMORY = 1_000_000;
  const first = await pageAt('/bg/missing', MEMORY);
  expect(first).toMatchObject({ status: 404 });
  rmSync(path.join(build, 'app'), { recursive: true });
  expect(await pageAt('/bg/missing', MEMORY)).toEqual(first);
});

it('has nothing to say about a page that was never made', async () => {
  expect(await pageAt('/bg/unknown')).toBeUndefined();
});
