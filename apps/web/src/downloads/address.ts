/** What "pnpm files:start" serves on this computer. */
const OURS = 'http://127.0.0.1:54330/development/';

/**
 * The place from which pages show files of members, with a slash at the end. It is not a part of our site, so
 * whatever a file holds, a browser never takes it for ours. Without it they show none: see docs/settings.md.
 */
export const DOWNLOADS_URL =
  process.env['NEXT_PUBLIC_DOWNLOADS_URL'] ??
  (process.env.NODE_ENV === 'development' ? OURS : undefined);
