import { openDatabase } from '@rodnapamet/db';
import { startWorker } from '../src/worker.ts';
import { testTools } from './tools.ts';

/** A worker that takes an event and never finishes. The test kills it in the middle. */
const [, , appUrl = '', systemUrl = ''] = process.argv;
startWorker({
  database: openDatabase({ appUrl, systemUrl }),
  tools: testTools(),
  log: () => undefined,
  leaseSeconds: 1,
  pauseMs: 20,
  consumers: [
    {
      name: 'search',
      events: ['village.renamed'],
      duty: 'rest',
      handle: () => {
        process.stdout.write('took it\n');
        return new Promise(() => undefined);
      },
    },
  ],
});
