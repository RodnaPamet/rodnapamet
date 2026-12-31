import { MAP_FILES } from '../map-files.ts';
import { MEDIA_URL } from '../media.ts';
import { DOWNLOADS_URL } from '../downloads/address.ts';
import { UPLOADS_URL } from '../uploads/address.ts';

/** The tools of "pnpm dev" make scripts from text and write styles into the page. */
const DEVELOPING = process.env.NODE_ENV === 'development';

/** What every answer tells the browser. */
const EVERYWHERE = {
  // Use the safe connection for a year, also when somebody types the address without "https".
  'strict-transport-security': 'max-age=31536000',
  // Believe what we say a file is, and do not guess.
  'x-content-type-options': 'nosniff',
  // Other sites learn that a visitor comes from us, but not from which page.
  'referrer-policy': 'strict-origin-when-cross-origin',
  // Pages of other sites that open ours get no hold of it.
  'cross-origin-opener-policy': 'same-origin',
  // Nothing on the site uses these yet. Recording in the browser will need the first two.
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

const policy = (rules: Record<string, string>) => ({
  'content-security-policy': Object.entries(rules)
    .map(([what, sources]) => `${what} ${sources}`)
    .join('; '),
});

/** Where pictures and sound come from: from us, from the place of our own films, and from the storage. */
const SHOWN = ["'self'", new URL(MEDIA_URL).origin, DOWNLOADS_URL].filter(Boolean).join(' ');

/**
 * What a page may load and do. The scripts that stand in the page itself are named by a second
 * policy, which cache-handler.ts gives to each page. A browser obeys both, so this one leaves them
 * open. The reasons are in docs/adr/0010-content-policy.md.
 */
const PAGES = policy({
  'default-src': "'none'",
  'script-src': `'self' 'unsafe-inline'${DEVELOPING ? " 'unsafe-eval'" : ''}`,
  'style-src': `'self'${DEVELOPING ? " 'unsafe-inline'" : ''}`,
  // Attributes only. They can not load or run anything.
  'style-src-attr': "'unsafe-inline'",
  'font-src': "'self'",
  'connect-src': UPLOADS_URL ? `'self' ${UPLOADS_URL}` : "'self'",
  'img-src': SHOWN,
  'media-src': SHOWN,
  'base-uri': "'none'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
});

/** Answers of the API are data. If a browser shows one as a page, it may do nothing. */
const API = policy({ 'default-src': "'none'", 'frame-ancestors': "'none'" });

/** The files of the map change perhaps once in a year, and an old one beside a new one does no harm. */
const WEEK = 7 * 24 * 3600;

const listed = (headers: Record<string, string>) =>
  Object.entries(headers).map(([key, value]) => ({ key, value }));

/** In the form that the settings of Next ask for. */
export const siteHeaders = () =>
  Promise.resolve([
    { source: '/:path*', headers: listed(EVERYWHERE) },
    { source: '/((?!api/).*)', headers: listed(PAGES) },
    { source: '/api/:path*', headers: listed(API) },
    {
      source: `${MAP_FILES}/:path*`,
      headers: listed({ 'cache-control': `public, max-age=${WEEK}` }),
    },
    {
      source: `${MAP_FILES}/tiles/:path*`,
      headers: listed({
        'content-encoding': 'gzip',
        'content-type': 'application/vnd.mapbox-vector-tile',
      }),
    },
  ]);
