import { systemClock } from '@rodnapamet/core/clock';
import { indexItem } from '@rodnapamet/core/search';
import { EXAMPLES } from '@rodnapamet/db/testing/examples';
import type { Database } from '@rodnapamet/db';

/** Lets the examples be found, as our worker does with everything that is published. */
export async function indexExamples(database: Pick<Database, 'withViewer' | 'withSystem'>) {
  for (const id of Object.values(EXAMPLES)) await indexItem(id, { database, clock: systemClock });
}
