import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { mayEnter } from './src/http/wall.ts';
import { routing } from './src/i18n/routing.ts';
import { settings } from './src/server/settings.ts';
import { VERSION } from './src/server/version.ts';
import { VERSION_COOKIE } from './src/version-cookie.ts';

const toItsLanguage = createMiddleware(routing);

/** Files have a dot in their name and no language. */
const leadOn = (request: NextRequest) =>
  request.nextUrl.pathname.includes('.') ? NextResponse.next() : toItsLanguage(request);

/** Stands before every page. The API has its own door: see src/server/route.ts. */
export default function proxy(request: NextRequest): NextResponse {
  const { stagingPassword } = settings();
  if (stagingPassword === undefined) return leadOn(request);
  if (!mayEnter(request.headers, stagingPassword)) {
    const headers = { 'www-authenticate': 'Basic realm="staging", charset="UTF-8"' };
    return new NextResponse(null, { status: 401, headers });
  }
  const answer = leadOn(request);
  // Otherwise a cache between us and the reader could show the page to somebody else.
  answer.headers.set('cache-control', 'private, no-cache');
  answer.cookies.set(VERSION_COOKIE, VERSION, { sameSite: 'lax' });
  return answer;
}

export const config = {
  // Everything except the API and the framework's own files.
  matcher: ['/((?!api/|_next/).*)'],
};
