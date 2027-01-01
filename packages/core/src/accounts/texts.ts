import type { Database } from '@rodnapamet/db';
import { CODE_MINUTES } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import type { Clock } from '../clock.ts';
import { fill } from '../fill.ts';
import type { Sms } from '../sms.ts';
import { NOTICES, wordsOf } from './notices.ts';
import { liveSince } from './phone-code.ts';
import { codeFor, type Call } from './tokens.ts';

export const TEXTS = { bg: bg.phone, en: en.phone };

export interface TextTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly sms: Sms;
  readonly clock: Clock;
  /** The codes are calculated from it. */
  readonly linkSecret: string;
  /** Telephones offer the code only on this site, so nobody types it into another by mistake. */
  readonly siteUrl: string;
  /** Where the team can be reached, for whoever has lost an account. */
  readonly teamMailbox: string;
}

/** Sends the code for which somebody waits. One that comes too late would only confuse. */
export async function sendPhoneCode(id: string, tools: TextTools): Promise<void> {
  const { database, clock } = tools;
  const now = clock.now();
  const call = await database.withSystem('Read who waits for a code', (tx) =>
    tx.phoneCode.findUnique({ where: { id, sentAt: null, createdAt: { gt: liveSince(now) } } }),
  );
  if (!call) return;
  await sendCode(call, call.phone, call.language, tools);
  await database.withSystem('Note that a code is on its way', (tx) =>
    tx.phoneCode.updateMany({ where: { id }, data: { sentAt: now } }),
  );
}

/** Sends the code to a telephone that a member wants to add. */
export async function textContactCode(id: string, tools: TextTools): Promise<void> {
  const { database, clock } = tools;
  const now = clock.now();
  const call = await database.withSystem('Read who waits for a code to a telephone', (tx) =>
    tx.contactCode.findUnique({
      where: { id, phone: { not: null }, sentAt: null, createdAt: { gt: liveSince(now) } },
      include: { member: { select: { language: true } } },
    }),
  );
  if (!call?.phone) return;
  await sendCode(call, call.phone, call.member.language, tools);
  await database.withSystem('Note that a code to a telephone is on its way', (tx) =>
    tx.contactCode.updateMany({ where: { id }, data: { sentAt: now } }),
  );
}

/**
 * Tells members at the telephone that they had before that something has changed. Whoever has an address
 * gets a letter too, so they need no message unless the telephone itself is no longer theirs.
 */
export async function textOfNewContact(
  id: string,
  { database, sms, clock, teamMailbox }: TextTools,
): Promise<void> {
  const former = await database.withSystem('Read whose telephone hears of a change', (tx) =>
    tx.formerContact.findUnique({
      where: { id, phone: { not: null }, textedAt: null },
      include: { member: { select: { language: true } } },
    }),
  );
  if (!former?.phone) return;
  const { phone, email, changed, member } = former;
  if (changed === 'phone' || email === null) {
    const { phoneRemoved, emailAdded } = TEXTS[member.language];
    const text = changed === 'phone' ? phoneRemoved : emailAdded;
    await sms.send({ id: `${id}.text`, to: phone, text: fill(text, { team: teamMailbox }) });
  }
  await database.withSystem('Note that a former telephone knows of a change', (tx) =>
    tx.formerContact.updateMany({ where: { id }, data: { textedAt: clock.now() } }),
  );
}

/** Tells members who have only a telephone. The others get a letter, which can say more. */
export async function textOfNotice(
  id: string,
  { database, sms, clock, teamMailbox }: TextTools,
): Promise<void> {
  const reason = 'Read whose telephone hears of their account';
  const news = await database.withSystem(reason, async (tx) => {
    const notice = await tx.accountNotice.findUnique({
      where: { id, toldAt: null, member: { email: null } },
      select: {
        ...{ kind: true, createdAt: true, memberId: true },
        member: { select: { phone: true, language: true } },
      },
    });
    if (!notice?.member.phone) return undefined;
    const words = await wordsOf(tx, notice, clock.now());
    const { kind, member } = notice;
    return words && { kind, to: notice.member.phone, language: member.language, words };
  });
  if (!news) return;
  const { kind, to, language, words } = news;
  const text = fill(TEXTS[language][NOTICES[kind]], { ...words, team: teamMailbox });
  await sms.send({ id: `${id}.text`, to, text });
  await database.withSystem('Note that a telephone knows of their account', (tx) =>
    tx.accountNotice.updateMany({ where: { id }, data: { toldAt: clock.now() } }),
  );
}

/** A number that does not exist gets no message, and needs none. */
async function sendCode(
  call: Call,
  to: string,
  language: keyof typeof TEXTS,
  { sms, linkSecret, siteUrl }: TextTools,
): Promise<void> {
  const words = {
    code: codeFor(linkSecret, call),
    minutes: String(CODE_MINUTES),
    site: new URL(siteUrl).hostname,
  };
  await sms.send({ id: `${call.id}.code`, to, text: fill(TEXTS[language].code, words) });
}
