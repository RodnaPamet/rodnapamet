/** What "pnpm files:start" serves on this computer. */
const OURS = 'http://127.0.0.1:54330/quarantine/';

/**
 * The place where files of members arrive, with a slash at the end. Pages may send to it and to no other
 * place outside the site. Without it they can send no files: see docs/settings.md.
 */
export const UPLOADS_URL =
  process.env['NEXT_PUBLIC_UPLOADS_URL'] ??
  (process.env.NODE_ENV === 'development' ? OURS : undefined);
