import createMiddleware from 'next-intl/middleware';
import { routing } from './src/i18n/routing.ts';

export default createMiddleware(routing);

export const config = {
  // Everything except the API, the framework's own files and anything with a file name.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
