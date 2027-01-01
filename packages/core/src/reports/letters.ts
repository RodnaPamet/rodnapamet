import { lastDayToObject, requestNumber } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { dayIn } from '../accounts/day.ts';
import { reportToken, type SentReport } from '../accounts/tokens.ts';
import { MOST_LETTERS, type RequestDesk } from '../data-requests/letters.ts';
import { fill } from '../fill.ts';

const LETTERS = { bg: bg.report, en: en.report };
/** The team reads Bulgarian. */
const TEAM = bg.report.team;

/** Where the link of a receipt leads. */
export const RECEIPT_PAGES = { bg: '/signal', en: '/en/report' };
/** Where our team answers reports. */
export const REPORTS_PAGE = '/ekip/signali';

const DAY = 86_400_000;

/**
 * Sends the receipt to whoever has left an address. Nobody has asked whether it is theirs, so the letter says nothing
 * of what they wrote, and only a few go to one address in a day.
 */
export async function acknowledgeReport(
  id: string,
  { database, post, clock, teamMailbox, linkSecret, siteUrl }: RequestDesk,
): Promise<void> {
  const report = await database.withSystem('Read who has sent a report', async (tx) => {
    const found = await tx.report.findUnique({
      where: { id, acknowledgedAt: null },
      select: { id: true, createdAt: true, email: true, language: true },
    });
    if (!found?.email) return undefined;
    const { email, createdAt } = found;
    const since = new Date(createdAt.getTime() - DAY);
    const earlier = await tx.report.count({
      where: { id: { not: id }, email, createdAt: { gt: since, lte: createdAt } },
    });
    return earlier < MOST_LETTERS ? { ...found, email } : undefined;
  });
  if (!report) return;
  const { subject, text } = LETTERS[report.language].received;
  const words = {
    number: requestNumber(id),
    link: linkToReceipt(report, { linkSecret, siteUrl }),
  };
  await post.send({
    ...{ id: `${id}.received`, to: report.email, replyTo: teamMailbox },
    ...{ subject: fill(subject, words), text: fill(text, words) },
  });
  await database.withSystem('Note that a report has been acknowledged', (tx) =>
    tx.report.updateMany({ where: { id }, data: { acknowledgedAt: clock.now() } }),
  );
}

/** Tells our team that there is a report. What it says stands only on the site, behind their second step. */
export async function handOverReport(
  id: string,
  { database, post, clock, teamMailbox, siteUrl }: RequestDesk,
): Promise<void> {
  const report = await database.withSystem('Read what a report is about', (tx) =>
    tx.report.findUnique({
      where: { id, handedOverAt: null },
      select: { kind: true, hidAt: true },
    }),
  );
  if (!report) return;
  const words = {
    number: requestNumber(id),
    kind: TEAM.kinds[report.kind],
    state: report.hidAt ? TEAM.hidden : TEAM.visible,
    link: linkForTeam(siteUrl, id),
  };
  const result = await post.send({
    ...{ id: `${id}.team`, to: teamMailbox },
    ...{ subject: fill(TEAM.subject, words), text: fill(TEAM.text, words) },
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');
  await database.withSystem('Note that our team has a report', (tx) =>
    tx.report.updateMany({ where: { id }, data: { handedOverAt: clock.now() } }),
  );
}

/**
 * Tells whoever has left an address that we have answered. What we have decided stands only on the page of the
 * receipt, because nobody has asked whether the address is theirs.
 */
export async function sendAnswer(
  id: string,
  { database, post, teamMailbox, linkSecret, siteUrl }: Omit<RequestDesk, 'clock'>,
): Promise<void> {
  const report = await database.withSystem('Read whom we have answered', (tx) =>
    tx.report.findUnique({
      where: { id, answeredAt: { not: null } },
      select: {
        ...{ id: true, createdAt: true, email: true, language: true, letters: true },
        ...{ outcome: true, answeredAt: true, objectedAt: true, reconsideredAt: true },
      },
    }),
  );
  const letter = report?.reconsideredAt ? 'final' : 'answer';
  if (!report?.email || report.letters.includes(letter)) return;
  const { subject, text, object, over } = LETTERS[report.language].answered;
  const until = lastDayToObject(report);
  const words = {
    number: requestNumber(id),
    link: linkToReceipt(report, { linkSecret, siteUrl }),
    next: until ? fill(object, { day: dayIn(report.language, new Date(until)) }) : over,
  };
  await post.send({
    ...{ id: `${id}.${letter}`, to: report.email },
    ...{ replyTo: teamMailbox, subject: fill(subject, words), text: fill(text, words) },
  });
  await noteLetter(database, id, letter);
}

/** Tells our team that somebody does not agree with our answer. */
export async function handOverObjection(
  id: string,
  { database, post, teamMailbox, siteUrl }: Omit<RequestDesk, 'clock' | 'linkSecret'>,
): Promise<void> {
  const waits = await database.withSystem('Read whether an objection waits', (tx) =>
    tx.report.count({
      where: {
        ...{ id, objectedAt: { not: null }, reconsideredAt: null },
        NOT: { letters: { has: 'objection' } },
      },
    }),
  );
  if (waits === 0) return;
  const words = { number: requestNumber(id), link: linkForTeam(siteUrl, id) };
  const result = await post.send({
    ...{ id: `${id}.objection`, to: teamMailbox },
    ...{ subject: fill(TEAM.objection.subject, words), text: fill(TEAM.objection.text, words) },
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');
  await noteLetter(database, id, 'objection');
}

const noteLetter = (
  database: RequestDesk['database'],
  id: string,
  letter: 'answer' | 'final' | 'objection',
) =>
  database.withSystem('Note which letter about a report has gone', (tx) =>
    tx.report.updateMany({ where: { id }, data: { letters: { push: letter } } }),
  );

const linkToReceipt = (
  report: SentReport & { readonly language: keyof typeof RECEIPT_PAGES },
  { linkSecret, siteUrl }: Pick<RequestDesk, 'linkSecret' | 'siteUrl'>,
): string => `${siteUrl}${RECEIPT_PAGES[report.language]}#${reportToken(linkSecret, report)}`;

const linkForTeam = (siteUrl: string, id: string): string => `${siteUrl}${REPORTS_PAGE}#${id}`;
