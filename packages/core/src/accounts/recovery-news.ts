import { RECOVERY_DAYS } from '@rodnapamet/domain';
import { fill } from '../fill.ts';
import { LETTER_PAGES, write, type LetterTools } from './letters.ts';
import { RECOVERY_NEWS } from './notices.ts';
import { TEXTS, type TextTools } from './texts.ts';
import { objectionToken } from './tokens.ts';

/** Writes to an address what it has to hear about the recovery of an account. */
export async function tellOfRecovery(id: string, tools: LetterTools): Promise<void> {
  const news = await newsFor(id, 'email', tools);
  if (!news) return;
  await write(tools, { id: `${id}.letter`, ...news });
  await noteSent(id, tools);
}

/** Tells a telephone the same in a few words. */
export async function textOfRecovery(id: string, tools: TextTools): Promise<void> {
  const news = await newsFor(id, 'phone', tools);
  if (!news) return;
  const { to, language, kind, words } = news;
  const text = fill(TEXTS[language][kind], { ...words, team: tools.teamMailbox });
  await tools.sms.send({ id: `${id}.text`, to, text });
  await noteSent(id, tools);
}

async function newsFor(
  id: string,
  way: 'email' | 'phone',
  { database, linkSecret, siteUrl }: LetterTools | TextTools,
) {
  const notice = await database.withSystem('Read who hears of the recovery of an account', (tx) =>
    tx.recoveryNotice.findUnique({
      where: { id, sentAt: null },
      include: { recovery: { include: { member: { select: { language: true } } } } },
    }),
  );
  const to = notice?.[way];
  if (!to) return undefined;
  const { kind, recovery } = notice;
  const { language } = recovery.member;
  // Before the approval there is no day, and the texts of that time do not speak of one.
  const from = recovery.approvedAt ?? recovery.openedAt;
  const day = new Date(from.getTime() + RECOVERY_DAYS * 86_400_000);
  const pages = LETTER_PAGES[language];
  const words = {
    day: DAY_FORMATS[language].format(day),
    wait: String(RECOVERY_DAYS),
    home: siteUrl + pages.home,
    stop: `${siteUrl}${pages.stop}#${objectionToken(linkSecret, recovery)}`,
  };
  return { to, language, kind: RECOVERY_NEWS[kind], words };
}

const inBulgaria = { dateStyle: 'long', timeZone: 'Europe/Sofia' } as const;
const DAY_FORMATS = {
  bg: new Intl.DateTimeFormat('bg-BG', inBulgaria),
  en: new Intl.DateTimeFormat('en-GB', inBulgaria),
};

const noteSent = (id: string, { database, clock }: LetterTools | TextTools) =>
  database.withSystem('Note that somebody knows of the recovery of an account', (tx) =>
    tx.recoveryNotice.updateMany({ where: { id }, data: { sentAt: clock.now() } }),
  );
