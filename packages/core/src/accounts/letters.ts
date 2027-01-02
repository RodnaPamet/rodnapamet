import type { Database, SystemTransaction } from '@rodnapamet/db';
import { CODE_MINUTES, TAKE_BACK_DAYS } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import type { Clock } from '../clock.ts';
import { SLIP_PAGES } from '../consent/slip-message.ts';
import { fill } from '../fill.ts';
import type { Post } from '../mail.ts';
import { NOTICES, wordsOf } from './notices.ts';
import { liveSince } from './phone-code.ts';
import { codeFor, linkToken, newsSlipOf, slipCodeFor, type LinkPurpose } from './tokens.ts';

const LETTERS = { bg: bg.account, en: en.account };
type Kind = keyof typeof LETTERS.bg;
type Language = keyof typeof LETTERS;
interface Answer {
  readonly kind: Kind;
  /** The page that does what was asked for, if this letter may lead to it. */
  readonly to?: 'confirm' | 'replace' | 'join';
}

/** Whose address it is. An account that was changed in the last days can still be taken back. */
type Owner = 'member' | 'changedMember' | 'formerMember' | 'stranger';

/** Which letter an address gets, and which one has a link. */
const ANSWERS = {
  new_account: {
    member: { kind: 'haveAccount' },
    changedMember: { kind: 'haveAccount' },
    formerMember: { kind: 'formerAddress' },
    stranger: { kind: 'newAccount', to: 'confirm' },
  },
  new_password: {
    member: { kind: 'newPassword', to: 'replace' },
    changedMember: { kind: 'takeBack', to: 'replace' },
    formerMember: { kind: 'takeBack', to: 'replace' },
    stranger: { kind: 'noAccount' },
  },
  // Members choose in their account. There they also see it, and can take it back.
  news: {
    member: { kind: 'newsInProfile' },
    changedMember: { kind: 'newsInProfile' },
    formerMember: { kind: 'news', to: 'join' },
    stranger: { kind: 'news', to: 'join' },
  },
} as const satisfies Record<LinkPurpose, Record<Owner, Answer>>;

/** The pages of the site to which our letters lead. */
export const LETTER_PAGES = {
  bg: {
    home: '/',
    confirm: '/potvardi-adresa',
    replace: '/nova-tayna-duma',
    forgotten: '/zabravena-tayna-duma',
    stop: '/spri-promyanata',
    join: '/potvardi-novini',
    profile: '/moyat-profil',
    data: '/moyat-profil/danni',
    brought: '/prinos',
    notifications: '/moyat-profil/izvestiya',
    stopNotifications: '/spri-izvestiyata',
  },
  en: {
    home: '/en',
    confirm: '/en/confirm-address',
    replace: '/en/new-password',
    forgotten: '/en/forgotten-password',
    stop: '/en/stop-change',
    join: '/en/confirm-news',
    profile: '/en/my-profile',
    data: '/en/my-profile/my-data',
    brought: '/en/contribute',
    notifications: '/en/my-profile/notifications',
    stopNotifications: '/en/stop-notifications',
  },
} as const;

/** What we write when there is nothing to take back. */
const OVER = { email: 'addressReturned', phone: 'numberGone' } as const;

const DAY = 86_400_000;
/** To one address in one day, whoever asks for them. */
const MOST_LETTERS = 10;

export interface LetterTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly post: Post;
  readonly clock: Clock;
  /** Signs the links in our letters. */
  readonly linkSecret: string;
  /** Where the site is, without a slash at the end. */
  readonly siteUrl: string;
  /** The mailbox that the team reads, for whoever answers a letter. */
  readonly teamMailbox: string;
}

/**
 * Writes to an address that somebody has given. What the letter says depends on whether the address has
 * an account, and nobody else hears of that.
 */
export async function answerProof(id: string, tools: LetterTools): Promise<void> {
  const { database, clock, linkSecret } = tools;
  const now = clock.now();
  const proof = await database.withSystem('Read what is asked for an address', async (tx) => {
    const found = await tx.addressProof.findUnique({ where: { id, answeredAt: null } });
    if (!found) return undefined;
    const { email } = found;
    const since = new Date(now.getTime() - DAY);
    const letters = await tx.addressProof.count({ where: { email, answeredAt: { gt: since } } });
    const members = await tx.member.count({ where: { email } });
    const changes = await tx.formerContact.count({ where: { email, until: { gt: now } } });
    return {
      ...found,
      hasNews: found.purpose === 'news' && (await readsNews(tx, newsSlipOf(linkSecret, email))),
      owner: ownerOf(members > 0, changes > 0),
      hasEnough: letters >= MOST_LETTERS,
    };
  });
  if (!proof) return;

  const { email, purpose, language, owner, hasNews, hasEnough } = proof;
  if (!hasEnough) {
    const { kind, to }: Answer = hasNews ? { kind: 'haveNews' } : ANSWERS[purpose][owner];
    const { siteUrl } = tools;
    const code = slipCodeFor(linkSecret, newsSlipOf(linkSecret, email));
    const words = {
      leave: `${siteUrl}${SLIP_PAGES[language]}#${code}`,
      ...(to && {
        link: `${siteUrl}${LETTER_PAGES[language][to]}#${linkToken(linkSecret, proof)}`,
      }),
    };
    await write(tools, { id: `${id}.letter`, to: email, language, kind, words });
  }
  await database.withSystem('Note that an address has its letter', (tx) =>
    tx.addressProof.updateMany({ where: { id }, data: { answeredAt: now } }),
  );
}

function ownerOf(isMember: boolean, hasChanged: boolean): Owner {
  if (isMember) return hasChanged ? 'changedMember' : 'member';
  return hasChanged ? 'formerMember' : 'stranger';
}

/** Whether our news already goes to this address, without an account. */
const readsNews = async (tx: SystemTransaction, slipId: string): Promise<boolean> =>
  (await tx.newsReader.count({ where: { consent: { slipId } } })) > 0;

/** Sends the code for whoever signs in with a profile at Google or Apple that has this address. */
export async function sendIdentityCode(id: string, tools: LetterTools): Promise<void> {
  const { database, clock, linkSecret } = tools;
  const now = clock.now();
  const call = await database.withSystem('Read who waits for a mailed code', async (tx) => {
    const found = await tx.identityCode.findUnique({
      where: { id, sentAt: null, createdAt: { gt: liveSince(now) } },
    });
    if (!found) return undefined;
    const since = new Date(now.getTime() - DAY);
    const letters = await tx.identityCode.count({
      where: { email: found.email, sentAt: { gt: since } },
    });
    return { ...found, hasEnough: letters >= MOST_LETTERS };
  });
  if (!call) return;

  const { email, language, provider, hasEnough } = call;
  if (!hasEnough) {
    const words = {
      code: codeFor(linkSecret, call),
      minutes: String(CODE_MINUTES),
      provider: { google: 'Google', apple: 'Apple' }[provider],
    };
    await write(tools, { id: `${id}.code`, to: email, language, kind: 'signInCode', words });
  }
  await database.withSystem('Note that a mailed code is on its way', (tx) =>
    tx.identityCode.updateMany({ where: { id }, data: { sentAt: now } }),
  );
}

/** Sends the code to an address that a member wants to add. */
export async function sendContactCode(id: string, tools: LetterTools): Promise<void> {
  const { database, clock, linkSecret } = tools;
  const now = clock.now();
  const call = await database.withSystem('Read who waits for a code to an address', (tx) =>
    tx.contactCode.findUnique({
      where: { id, email: { not: null }, sentAt: null, createdAt: { gt: liveSince(now) } },
      include: { member: { select: { language: true } } },
    }),
  );
  if (!call?.email) return;
  await write(tools, {
    id: `${id}.code`,
    to: call.email,
    language: call.member.language,
    kind: 'contactCode',
    words: { code: codeFor(linkSecret, call), minutes: String(CODE_MINUTES) },
  });
  await database.withSystem('Note that a code to an address is on its way', (tx) =>
    tx.contactCode.updateMany({ where: { id }, data: { sentAt: now } }),
  );
}

/**
 * Tells members at the address that they had before that something has changed, in case it was somebody
 * else. From there they can take the account back, unless this is the news that it was taken back, or
 * that somebody else has their number now.
 */
export async function tellOfNewContact(id: string, tools: LetterTools): Promise<void> {
  const { database, clock } = tools;
  const former = await database.withSystem('Read whose address or telephone has changed', (tx) =>
    tx.formerContact.findUnique({
      where: { id, email: { not: null }, writtenAt: null },
      include: { member: { select: { language: true } } },
    }),
  );
  if (!former?.email) return;
  const { email, changed, createdAt, until, member } = former;
  const isOver = until <= createdAt;
  await write(tools, {
    id: `${id}.letter`,
    to: email,
    language: member.language,
    kind: isOver ? OVER[changed] : `${changed}Changed`,
  });
  await database.withSystem('Note that a former address knows of a change', (tx) =>
    tx.formerContact.updateMany({ where: { id }, data: { writtenAt: clock.now() } }),
  );
}

/** Tells members that they have a new password, in case it was somebody else who set it. */
export async function tellOfNewPassword(memberId: string, tools: LetterTools): Promise<void> {
  const { database, clock } = tools;
  const changed = await database.withSystem('Read who has a new password', (tx) =>
    tx.password.findUnique({
      where: { memberId, toldAt: null },
      select: { changedAt: true, member: { select: { email: true, language: true } } },
    }),
  );
  if (!changed) return;
  const { changedAt, member } = changed;
  if (member.email) {
    await write(tools, {
      id: `${memberId}.password.${changedAt.getTime()}`,
      to: member.email,
      language: member.language,
      kind: 'passwordChanged',
    });
  }
  await database.withSystem('Note that a member knows of the new password', (tx) =>
    tx.password.updateMany({ where: { memberId, changedAt }, data: { toldAt: clock.now() } }),
  );
}

/** Tells members of what has happened to their account: to the second step, or that it is to go. */
export async function tellOfNotice(id: string, tools: LetterTools): Promise<void> {
  const { database, clock } = tools;
  const news = await database.withSystem('Read who hears of their account', async (tx) => {
    const notice = await tx.accountNotice.findUnique({
      where: { id, toldAt: null },
      select: {
        ...{ kind: true, createdAt: true, memberId: true },
        member: { select: { email: true, language: true } },
      },
    });
    if (!notice?.member.email) return undefined;
    const words = await wordsOf(tx, notice, clock.now());
    const { kind, member } = notice;
    return words && { kind, to: notice.member.email, language: member.language, words };
  });
  if (!news) return;
  const { kind, to, language, words } = news;
  await write(tools, { id: `${id}.letter`, to, language, kind: NOTICES[kind], words });
  await database.withSystem('Note that a member knows of their account', (tx) =>
    tx.accountNotice.updateMany({ where: { id }, data: { toldAt: clock.now() } }),
  );
}

interface AccountLetter {
  readonly id: string;
  readonly to: string;
  readonly language: Language;
  readonly kind: Kind;
  /** What stands in this letter only. */
  readonly words?: Readonly<Record<string, string>> | undefined;
  /** Where a mail program can stop letters of this kind by itself. */
  readonly unsubscribe?: string;
}

export async function write(
  { post, siteUrl, teamMailbox }: LetterTools,
  { id, to, language, kind, words, unsubscribe }: AccountLetter,
): Promise<void> {
  const { subject, text } = LETTERS[language][kind];
  const { home, forgotten, profile, data, brought } = LETTER_PAGES[language];
  const usual = {
    home: siteUrl + home,
    profile: siteUrl + profile,
    data: siteUrl + data,
    brought: siteUrl + brought,
    forgotten: siteUrl + forgotten,
    days: String(TAKE_BACK_DAYS),
  };
  // An address that does not exist gets no letter, and needs none.
  await post.send({
    id,
    to,
    replyTo: teamMailbox,
    subject,
    text: fill(text, { ...usual, ...words }),
    ...(unsubscribe !== undefined && { unsubscribe }),
  });
}
