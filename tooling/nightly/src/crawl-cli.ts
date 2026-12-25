import { crawl } from './crawl.ts';

/** Visits every page of the site at SITE. docs/ci.md says which site is worth it. */
process.exitCode = await crawl({
  site: process.env['SITE'] ?? 'http://127.0.0.1:3000',
  password: process.env['STAGING_PASSWORD'],
  perSecond: 50,
  // As in deploy/google/site.tf.
  atOnce: 40,
  // Each of 10,330 places has a page in two languages, except a few that joined another.
  fewest: 20_000,
  print: console.log,
});
