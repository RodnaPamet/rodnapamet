import type NextsOwn from 'next/dist/server/lib/incremental-cache/file-system-cache.js';
import { createRequire } from 'node:module';
import { POLICY, scriptsOf } from './src/http/page-scripts.ts';
import { MISSING_PAGE } from './src/shell/missing.ts';

// Next builds this class for "require" only.
const { default: FileSystemCache } = createRequire(import.meta.url)(
  'next/dist/server/lib/incremental-cache/file-system-cache.js',
) as { default: typeof NextsOwn };

type Asked = Parameters<InstanceType<typeof FileSystemCache>['get']>;

/**
 * Hands out finished pages as Next itself does, with two additions. Each page names the scripts that
 * may run in it: see docs/adr/0010-content-policy.md. And the page for addresses that do not exist
 * says so with its status, which Next lets only its own page do.
 */
export default class PageCache extends FileSystemCache {
  override async get(...asked: Asked) {
    const found = await super.get(...asked);
    const page = found?.value;
    // A page stays in memory after the first time, together with what was added to it.
    if (page && 'html' in page && !page.headers?.[POLICY]) {
      page.headers = { ...page.headers, [POLICY]: scriptsOf(page.html) };
      if (asked[0].endsWith(MISSING_PAGE)) page.status = 404;
    }
    return found;
  }
}
