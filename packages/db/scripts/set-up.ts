import { openDatabase } from '../src/database.ts';
import { bringPlaces, readPlaces } from '../src/places.ts';
import { addressesFrom, setUp } from '../src/set-up.ts';

/**
 * Prepares a database server for the site: roles, tables and the list of places. It runs before every
 * deployment and changes only what is not there yet. docs/settings.md lists the addresses it needs.
 */
try {
  const addresses = addressesFrom(process.env);
  await setUp(addresses);
  const database = openDatabase({ appUrl: addresses.app, systemUrl: addresses.system });
  try {
    const { areas, settlements } = await bringPlaces(database, await readPlaces());
    console.log(
      `List of places: ${areas} areas and ${settlements} settlements are new or changed.`,
    );
  } finally {
    await database.close();
  }
} catch (error) {
  // These texts name roles, databases and servers, and never a password.
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
