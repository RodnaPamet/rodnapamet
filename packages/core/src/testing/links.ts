import type { Links } from '../links.ts';

/** Addresses that tell a test what was asked for, and lead nowhere. */
export const testLinks: Links = {
  to: (key, { seconds, asDownload }) =>
    Promise.resolve(`https://files.invalid/${key}?for=${seconds}${asDownload ? '&save' : ''}`),
};
