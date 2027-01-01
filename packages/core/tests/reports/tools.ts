import { randomBytes, randomUUID } from 'node:crypto';
import type { Report } from '@rodnapamet/contracts';
import type { RequestDesk } from '../../src/data-requests/letters.ts';
import { sendReport } from '../../src/reports/index.ts';
import { memoryPost } from '../../src/testing/index.ts';
import { HOUR, SITE } from '../accounts/tools.ts';
import { DONKA } from '../archive/tools.ts';
import { reviews } from '../reviews/tools.ts';

export const TEAM = 'team@example.org';
export const VERA = 'vera@example.org';
const MINUTE = HOUR / 60;

/** An item of Boyan that everybody can see, and Vera, who has no account and knows something about it. */
export async function published(unknownAddresses: readonly string[] = []) {
  const all = await reviews();
  const { database, clock, iva } = all;
  const item = await all.waiting({ mentions: [DONKA] });
  await all.take(iva, item);
  await all.publish(iva, item);
  const sentAt = clock.now();
  clock.advance(MINUTE);

  const linkSecret = randomBytes(16).toString('hex');
  const tools = { database, clock, linkSecret };
  const post = memoryPost(unknownAddresses);
  const desk: RequestDesk = { ...tools, post, teamMailbox: TEAM, siteUrl: SITE };
  const report = (changes: Partial<Report> = {}): Report => ({
    ...{ id: randomUUID(), item, kind: 'alive', isTrue: true, language: 'bg' },
    ...{ name: 'Вера Примерова', email: VERA },
    explanation: 'Донка ми е леля и е жива.\n\nЖивее в {number}.',
    ...changes,
  });
  const events = async () => {
    const { rows } = await database.admin.query<{ about: string }>(
      "SELECT aggregate_id AS about FROM outbox WHERE name = 'report.sent' ORDER BY position",
    );
    return rows.map(({ about }) => about);
  };
  /** Whether one of us has confirmed that the woman on the photograph has died. */
  const isConfirmed = async () => {
    const { rows } = await database.admin.query<{ is: boolean }>(
      'SELECT confirmed_by IS NOT NULL AS is FROM person_mention WHERE item_id = $1',
      [item],
    );
    return rows.map(({ is }) => is);
  };
  return {
    ...{ ...all, item, sentAt, tools, desk, post, report, events, isConfirmed },
    send: (sent: Report) => sendReport(sent, tools),
  };
}
