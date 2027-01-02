import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import { turnedAway } from './src/http/wall.ts';
import { type Locale, routing } from './src/i18n/routing.ts';
import { MAP_FILES } from './src/map-files.ts';
import { moveOf, readable } from './src/old-addresses.ts';
import { whetherPublic } from './src/server/archive.ts';
import { findMunicipality, findSettlement } from './src/server/places.ts';
import { settings } from './src/server/settings.ts';
import { VERSION } from './src/server/version.ts';
import { itemAt } from './src/shell/item-address.ts';
import { CLOSED_PAGE, MISSING_PAGE } from './src/shell/missing.ts';
import {
  isPage,
  isPattern,
  municipalityAt,
  settlementAt,
  settlementPage,
  type SettlementPlace,
} from './src/shell/site-map.ts';
import { VERSION_COOKIE } from './src/version-cookie.ts';

const toItsLanguage = createMiddleware(routing);

const ICONS = new Set(['/icon.png', '/apple-icon.png']);
/** The only files beside the pages. Any other address is a page, and most likely not found. */
const FILES = new Set(['/robots.txt', '/sitemap.xml', ...ICONS]);
const isFile = (pathname: string) => FILES.has(pathname) || pathname.startsWith(`${MAP_FILES}/`);

/** "patterns" says whether the samples in /obraztsi may be seen. */
async function leadOn(request: NextRequest, patterns: boolean): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  if (isFile(pathname)) return NextResponse.next();
  const address = readable(pathname);
  if (address === undefined) return missing(request, `/${routing.defaultLocale}`);
  const move = moveOf(address);
  if (move) return NextResponse.redirect(new URL(move.to, request.url), move.status);

  const answer = toItsLanguage(request);
  // On the way to the right address of a page, or to the page itself.
  if (answer.headers.has('location')) return answer;
  const folder = new URL(answer.headers.get('x-middleware-rewrite') ?? request.url).pathname;
  const isThere =
    isPage(folder) || (patterns && isPattern(folder)) || (await isMunicipality(folder));
  if (isThere) return answer;
  const language = folder.slice(1, '/bg'.length) as Locale;
  const item = itemAt(folder);
  if (item !== undefined) return (await toItem(item, answer)) ?? missing(request, `/${language}`);
  const right = await addressOfSettlement(folder, language, address);
  if (right === undefined) return missing(request, `/${language}`);
  return right === address ? onlyForNow(answer) : moved(request, right);
}

/** What was hidden may not be seen a moment longer, so every visit asks anew, and no cache on the way keeps it. */
async function toItem(item: string, page: NextResponse): Promise<NextResponse | undefined> {
  try {
    if (!(await whetherPublic(item))) return undefined;
  } catch {
    // The page may still be at hand. But nobody can say whether it may be seen.
    return new NextResponse(null, { status: 503, headers: { 'retry-after': '60' } });
  }
  return onlyForNow(page);
}

/** No cache on the way may keep a page that shows something from the archive. Ours keeps it for a minute. */
function onlyForNow(page: NextResponse): NextResponse {
  page.headers.set('cache-control', 'private, no-cache');
  return page;
}

async function isMunicipality(folder: string): Promise<boolean> {
  const municipality = municipalityAt(folder);
  if (!municipality) return false;
  try {
    return (await findMunicipality(municipality)) !== undefined;
  } catch {
    // Without a database the page may still be at hand from an earlier visit.
    return true;
  }
}

/** The right address of the settlement whose number stands in the one that was asked for. */
async function addressOfSettlement(folder: string, language: Locale, asked: string) {
  const id = settlementAt(folder);
  if (id === undefined) return undefined;
  try {
    const found = await findSettlement(id);
    return found && addressIn(language, settlementPage(found.settlement));
  } catch {
    // As with municipalities, the page may still be at hand.
    return asked;
  }
}

/** By hand, because addressOf() of the pages needs a part of Next.js that is missing in this file. */
function addressIn(language: Locale, { pathname, params }: SettlementPlace): string {
  const start = language === routing.defaultLocale ? '' : `/${language}`;
  return start + routing.pathnames[pathname][language].replace('[settlement]', params.settlement);
}

function moved(request: NextRequest, address: string): NextResponse {
  const to = new URL(address, request.url);
  to.search = request.nextUrl.search;
  const answer = NextResponse.redirect(to, 308);
  // If a name is ever put back, a browser that kept this would be led round in circles.
  answer.headers.set('cache-control', 'no-cache');
  return answer;
}

function missing(request: NextRequest, language: string): NextResponse {
  const answer = NextResponse.rewrite(new URL(language + MISSING_PAGE, request.url));
  // There may be a page at this address tomorrow, so nobody shall keep this one.
  answer.headers.set('cache-control', 'no-cache');
  return answer;
}

/** Here we get into a site that is closed for a while. Browsers then send the password everywhere. */
const ENTRANCE = '/enter';

/** What everybody else sees of it. Nothing on the way asks the database, which may be missing. */
function closed(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname === ENTRANCE) return askForPassword();
  if (ICONS.has(pathname)) return NextResponse.next();
  const language =
    routing.locales.find((locale) => `${pathname}/`.startsWith(`/${locale}/`)) ??
    routing.defaultLocale;
  const answer = NextResponse.rewrite(new URL(`/${language}${CLOSED_PAGE}`, request.url));
  answer.headers.set('cache-control', 'no-store');
  // In seconds. Search engines read it, and keep what they know of us until then.
  answer.headers.set('retry-after', '3600');
  return answer;
}

function askForPassword(): NextResponse {
  const headers = { 'www-authenticate': 'Basic realm="staging", charset="UTF-8"' };
  return new NextResponse(null, { status: 401, headers });
}

/** Stands before every page. The API has its own door: see src/server/route.ts. */
export default async function proxy(request: NextRequest): Promise<NextResponse> {
  const passwords = settings();
  const { stagingPassword, closedPassword } = passwords;
  if (stagingPassword === undefined && closedPassword === undefined) {
    return leadOn(request, process.env.NODE_ENV === 'development');
  }
  const reason = turnedAway(request.headers, passwords);
  if (reason) return reason === 'unavailable' ? closed(request) : askForPassword();
  if (request.nextUrl.pathname === ENTRANCE) {
    return NextResponse.redirect(new URL('/', request.url));
  }
  const answer = await leadOn(request, stagingPassword !== undefined);
  // Otherwise a cache between us and the reader could show the page to somebody else.
  answer.headers.set('cache-control', 'private, no-cache');
  answer.cookies.set(VERSION_COOKIE, VERSION, { sameSite: 'lax' });
  return answer;
}

export const config = {
  // Everything except the API and the framework's own files.
  matcher: ['/((?!api/|_next/).*)'],
};
