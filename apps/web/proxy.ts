import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import { mayEnter } from './src/http/wall.ts';
import { routing } from './src/i18n/routing.ts';
import { moveOf, readable } from './src/old-addresses.ts';
import { settings } from './src/server/settings.ts';
import { VERSION } from './src/server/version.ts';
import { MISSING_PAGE } from './src/shell/missing.ts';
import { isPage, isPattern } from './src/shell/site-map.ts';
import { VERSION_COOKIE } from './src/version-cookie.ts';

const toItsLanguage = createMiddleware(routing);

/** The only files beside the pages. Any other address is a page, and most likely not found. */
const FILES = new Set(['/robots.txt', '/sitemap.xml', '/icon.png', '/apple-icon.png']);

/** "patterns" says whether the samples in /obraztsi may be seen. */
function leadOn(request: NextRequest, patterns: boolean): NextResponse {
  const { pathname } = request.nextUrl;
  if (FILES.has(pathname)) return NextResponse.next();
  const address = readable(pathname);
  if (address === undefined) return missing(request, `/${routing.defaultLocale}`);
  const move = moveOf(address);
  if (move) return NextResponse.redirect(new URL(move.to, request.url), move.status);

  const answer = toItsLanguage(request);
  // On the way to the right address of a page, or to the page itself.
  if (answer.headers.has('location')) return answer;
  const folder = new URL(answer.headers.get('x-middleware-rewrite') ?? request.url).pathname;
  if (isPage(folder) || (patterns && isPattern(folder))) return answer;
  return missing(request, folder.slice(0, '/bg'.length));
}

function missing(request: NextRequest, language: string): NextResponse {
  const answer = NextResponse.rewrite(new URL(language + MISSING_PAGE, request.url));
  // There may be a page at this address tomorrow, so nobody shall keep this one.
  answer.headers.set('cache-control', 'no-cache');
  return answer;
}

/** Stands before every page. The API has its own door: see src/server/route.ts. */
export default function proxy(request: NextRequest): NextResponse {
  const { stagingPassword } = settings();
  if (stagingPassword === undefined) {
    return leadOn(request, process.env.NODE_ENV === 'development');
  }
  if (!mayEnter(request.headers, stagingPassword)) {
    const headers = { 'www-authenticate': 'Basic realm="staging", charset="UTF-8"' };
    return new NextResponse(null, { status: 401, headers });
  }
  const answer = leadOn(request, true);
  // Otherwise a cache between us and the reader could show the page to somebody else.
  answer.headers.set('cache-control', 'private, no-cache');
  answer.cookies.set(VERSION_COOKIE, VERSION, { sameSite: 'lax' });
  return answer;
}

export const config = {
  // Everything except the API and the framework's own files.
  matcher: ['/((?!api/|_next/).*)'],
};
