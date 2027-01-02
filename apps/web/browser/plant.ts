import { openDatabase } from '@rodnapamet/db';
import { plantExamplesAt } from '@rodnapamet/db/testing/examples';
import { indexExamples } from '../tests/example-items.ts';
import { SETTINGS } from './servers.ts';
import { VILLAGE } from './site.ts';

/** Before all tests: the database knows every village, but the archive of a new one is empty. */
export default async function plant(): Promise<void> {
  await plantExamplesAt(SETTINGS.APP_DATABASE_URL, VILLAGE);
  const database = openDatabase({
    appUrl: SETTINGS.APP_DATABASE_URL,
    systemUrl: SETTINGS.SYSTEM_DATABASE_URL,
  });
  try {
    await indexExamples(database);
  } finally {
    await database.close();
  }
}
