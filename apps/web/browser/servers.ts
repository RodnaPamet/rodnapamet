import { randomBytes } from 'node:crypto';
import { DEVELOPMENT } from '@rodnapamet/core/settings';
import { fromElsewhere, SERVER_SETTINGS } from '@rodnapamet/core/testing';

const VISITORS_PORT = '3100';
const BUILDERS_PORT = '3101';
const CLOSED_PORT = '3102';
const at = (port: string) => `http://127.0.0.1:${port}`;

/** Playwright reads this file again in every process, and all of them need the same password. */
const PASSWORD = (process.env['TEST_SITE_PASSWORD'] ??= randomBytes(18).toString('hex'));

/** The database of "pnpm db:start", unless somebody names another one, as CI does. */
const { APP_DATABASE_URL, SYSTEM_DATABASE_URL } = { ...DEVELOPMENT, ...process.env };

/** What both servers are told. */
export const SETTINGS = {
  ...SERVER_SETTINGS,
  APP_DATABASE_URL: fromElsewhere(APP_DATABASE_URL),
  SYSTEM_DATABASE_URL: fromElsewhere(SYSTEM_DATABASE_URL),
  HOSTNAME: '0.0.0.0', // Next would answer only under this name, and in a container that is its own.
};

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

/** And as everybody finds it while it is closed. */
export const CLOSED_SITE = {
  url: at(CLOSED_PORT),
  env: { PORT: CLOSED_PORT, CLOSED_PASSWORD: PASSWORD },
};
