import { requestNumber } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { reportToken } from '../accounts/tokens.ts';
import { MOST_LETTERS, type RequestDesk } from '../data-requests/letters.ts';
import { fill } from '../fill.ts';

const LETTERS = { bg: bg.report, en: en.report };
/** The team reads Bulgarian. */
const TEAM = bg.report.team;

/** Where the link of a receipt leads. */
export const RECEIPT_PAGES = { bg: '/signal', en: '/en/report' };
/** Where our team looks at what waits. */
export const REVIEW_PAGE = '/ekip/pregled';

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
    link: `${siteUrl}${RECEIPT_PAGES[report.language]}#${reportToken(linkSecret, report)}`,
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
    link: `${siteUrl}${REVIEW_PAGE}`,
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
