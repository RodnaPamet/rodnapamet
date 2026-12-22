import { randomBytes } from 'node:crypto';

const VISITORS_PORT = '3100';
const BUILDERS_PORT = '3101';
const at = (port: string) => `http://127.0.0.1:${port}`;

/** Playwright reads this file again in every process, and all of them need the same password. */
const PASSWORD = (process.env['TEST_SITE_PASSWORD'] ??= randomBytes(18).toString('hex'));

/** The site as visitors get it. */
export const SITE = { url: at(VISITORS_PORT), env: { PORT: VISITORS_PORT } };

/** The same build as a test site: behind a password, and with the samples for new sections. */
export const TEST_SITE = {
  url: at(BUILDERS_PORT),
  env: { PORT: BUILDERS_PORT, STAGING_PASSWORD: PASSWORD, VERSION: 'browser-tests' },
  visitor: {
    baseURL: at(BUILDERS_PORT),
    httpCredentials: { username: 'somebody', password: PASSWORD },
  },
};
