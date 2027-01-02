import type NextsOwn from 'next/dist/server/lib/incremental-cache/file-system-cache.js';
import { createRequire } from 'node:module';
import { POLICY, scriptsOf } from './src/http/page-scripts.ts';
import { showsItems } from './src/shell/item-address.ts';
import { CLOSED_PAGE, MISSING_PAGE } from './src/shell/missing.ts';

// Next builds this class for "require" only.
const { default: FileSystemCache } = createRequire(import.meta.url)(
  'next/dist/server/lib/incremental-cache/file-system-cache.js',
) as { default: typeof NextsOwn };

type Cache = InstanceType<typeof FileSystemCache>;
type Settings = ConstructorParameters<typeof FileSystemCache>[0];
type Asked = Parameters<Cache['get']>;
type Kept = Parameters<Cache['set']>;

/** How long a page that shows something from the archive is good for. */
const ITEM_SECONDS = 60;

/**
 * Keeps finished pages as Next itself does, with three additions. Each page names the scripts that may
 * run in it: see docs/adr/0010-content-policy.md. And the page for addresses that do not exist says so
 * with its status, which Next lets only its own page do, as does the page of a site that is closed. Next would show a page once more when its time
 * is over, however long ago that was. Somebody may have asked us to take something out of the archive, so
 * where its items are shown such a page counts as missing: see docs/adr/0047-the-page-of-an-item.md.
 *
 * A page that is made on its first visit stays in memory only, because on our servers the site may not
 * change its own files.
 */
export default class PageCache extends FileSystemCache {
  constructor(settings: Settings) {
    super({ ...settings, flushToDisk: false });
  }

  override async get(...asked: Asked) {
    const found = await super.get(...asked);
    if (showsItems(asked[0]) && isOver(found?.lastModified)) return null;
    complete(asked[0], found?.value);
    return found;
  }

  /** The first visitor gets the page that is kept here, so it needs the names of its scripts now. */
  override async set(...kept: Kept) {
    complete(kept[0], kept[1]);
    await super.set(...kept);
  }
}

const isOver = (made = 0) => Date.now() - made > ITEM_SECONDS * 1000;

/** A page stays in memory after the first time, together with what is added to it here. */
function complete(address: string, page: Kept[1] | undefined): void {
  if (!page || !('html' in page) || page.headers?.[POLICY]) return;
  page.headers = { ...page.headers, [POLICY]: scriptsOf(page.html) };
  if (address.endsWith(MISSING_PAGE)) page.status = 404;
  if (address.endsWith(CLOSED_PAGE)) page.status = 503;
}
