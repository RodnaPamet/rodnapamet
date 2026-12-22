import { addressesFrom, setUp } from '../src/set-up.ts';

/** Prepares a database server for the site. docs/settings.md lists the addresses that it needs. */
try {
  await setUp(addressesFrom(process.env));
} catch (error) {
  // These texts name roles, databases and servers, and never a password.
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
