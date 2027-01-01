import { randomBytes, randomUUID } from 'node:crypto';
import type { Report, ReportAnswer } from '@rodnapamet/contracts';
import type { RequestDesk } from '../../src/data-requests/letters.ts';
import { answerReport, objectToAnswer, sendReport } from '../../src/reports/index.ts';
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
  const happened = async (name: string) => {
    const { rows } = await database.admin.query<{ about: string }>(
      'SELECT aggregate_id AS about FROM outbox WHERE name = $1 ORDER BY position',
      [name],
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
    ...{ ...all, item, sentAt, tools, desk, post, report, happened, isConfirmed },
    events: () => happened('report.sent'),
    send: (sent: Report) => sendReport(sent, tools),
  };
}

/** A report that Iva has answered, and what Vera and Ana can do then. */
export async function answered(
  changes: Partial<Report>,
  answer: ReportAnswer,
  unknownAddresses: readonly string[] = [],
) {
  const all = await published(unknownAddresses);
  const { iva, ana, tools } = all;
  const sent = all.report(changes);
  const { receipt } = await all.send(sent);
  await answerReport(await iva.now(), { id: sent.id, ...answer }, tools);
  const objection = 'Не е така. Живял съм там и помня къщата.';
  return {
    ...{ ...all, sent, receipt, objection },
    object: (text = objection) => objectToAnswer({ token: receipt, objection: text }, tools),
    reply: async (last: ReportAnswer) =>
      answerReport(await ana.now(), { id: sent.id, ...last }, tools),
  };
}
