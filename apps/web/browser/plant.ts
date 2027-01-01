import { plantExamplesAt } from '@rodnapamet/db/testing/examples';
import { SETTINGS } from './servers.ts';
import { VILLAGE } from './site.ts';

/** Before all tests: the database knows every village, but the archive of a new one is empty. */
export default () => plantExamplesAt(SETTINGS.APP_DATABASE_URL, VILLAGE);
