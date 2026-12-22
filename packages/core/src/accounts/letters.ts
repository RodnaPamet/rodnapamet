import type { Database } from '@rodnapamet/db';
import { CODE_MINUTES } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import type { Clock } from '../clock.ts';
import { fill } from '../fill.ts';
import type { Post } from '../mail.ts';
import { liveSince } from './phone-code.ts';
import { codeFor, linkToken, type LinkPurpose } from './tokens.ts';

const LETTERS = { bg: bg.account, en: en.account };
type Kind = keyof typeof LETTERS.bg;
type Language = keyof typeof LETTERS;
interface Answer {
  readonly kind: Kind;
  /** The page that does what was asked for, if this letter may lead to it. */
  readonly to?: 'confirm' | 'replace';
}

/** Which letter an address gets, depending on whether it has an account, and which one has a link. */
const ANSWERS = {
  new_account: { member: { kind: 'haveAccount' }, stranger: { kind: 'newAccount', to: 'confirm' } },
  new_password: { member: { kind: 'newPassword', to: 'replace' }, stranger: { kind: 'noAccount' } },
} as const satisfies Record<LinkPurpose, Record<'member' | 'stranger', Answer>>;

/** The pages of the site to which our letters lead. */
export const LETTER_PAGES = {
  bg: {
    home: '/',
    confirm: '/potvardi-adresa',
    replace: '/nova-tayna-duma',
    forgotten: '/zabravena-tayna-duma',
  },
  en: {
    home: '/en',
    confirm: '/en/confirm-address',
    replace: '/en/new-password',
    forgotten: '/en/forgotten-password',
  },
} as const;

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
    return { ...found, isMember: members > 0, hasEnough: letters >= MOST_LETTERS };
  });
  if (!proof) return;

  const { email, purpose, language, isMember, hasEnough } = proof;
  if (!hasEnough) {
    const { kind, to }: Answer = ANSWERS[purpose][isMember ? 'member' : 'stranger'];
    const words = to && {
      link: `${tools.siteUrl}${LETTER_PAGES[language][to]}#${linkToken(linkSecret, proof)}`,
    };
    await write(tools, { id: `${id}.letter`, to: email, language, kind, words });
  }
  await database.withSystem('Note that an address has its letter', (tx) =>
    tx.addressProof.updateMany({ where: { id }, data: { answeredAt: now } }),
  );
}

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

interface AccountLetter {
  readonly id: string;
  readonly to: string;
  readonly language: Language;
  readonly kind: Kind;
  /** What stands in this letter only. */
  readonly words?: Readonly<Record<string, string>> | undefined;
}

async function write(
  { post, siteUrl, teamMailbox }: LetterTools,
  { id, to, language, kind, words }: AccountLetter,
): Promise<void> {
  const { subject, text } = LETTERS[language][kind];
  const { home, forgotten } = LETTER_PAGES[language];
  const pages = { home: siteUrl + home, forgotten: siteUrl + forgotten };
  // An address that does not exist gets no letter, and needs none.
  await post.send({
    id,
    to,
    replyTo: teamMailbox,
    subject,
    text: fill(text, { ...pages, ...words }),
  });
}
