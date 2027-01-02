import { randomUUID } from 'node:crypto';
import type { Suspension } from '@rodnapamet/contracts';
import { emit, NOBODY, type SystemTransaction } from '@rodnapamet/db';
import { ROLES } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { note } from '../audit.ts';
import { fill } from '../fill.ts';
import { suspensionOf } from '../suspension.ts';
import { dayIn, type Language } from './day.ts';

const NEWS = { bg: bg.news, en: en.news };
const ITEMS = {
  bg: bg.copy.tables.archive_item.words.kind,
  en: en.copy.tables.archive_item.words.kind,
};
const ROLE_NAMES = {
  bg: bg.copy.tables.role_grant.words.role,
  en: en.copy.tables.role_grant.words.role,
};

/** Of what members hear, and how the letter and the text message about it are called in messages/. */
export const NOTICES = {
  app_added: 'appAdded',
  app_removed: 'appRemoved',
  codes_renewed: 'codesRenewed',
  code_used: 'codeUsed',
  codes_missed: 'codesMissed',
  passkey_added: 'passkeyAdded',
  passkey_removed: 'passkeyRemoved',
  leaving: 'leaving',
  staying: 'staying',
  death_reported: 'deathReported',
  suspended: 'suspended',
  suspension_lifted: 'suspensionLifted',
  roles_changed: 'rolesChanged',
  item_taken_down: 'itemTakenDown',
  item_removed: 'itemRemoved',
  item_reported: 'itemReported',
} as const;

/** What our team did. Of these it stands written down who did it, so they are not noted once more. */
const DONE_BY_TEAM: readonly (keyof typeof NOTICES)[] = [
  'death_reported',
  'suspended',
  'suspension_lifted',
  'roles_changed',
  'item_taken_down',
  'item_removed',
];

/** What is heard of a recovery, by the member and by whoever asks for the account. */
export const RECOVERY_NEWS = {
  claimed: 'recoveryClaimed',
  granted: 'recoveryGranted',
  moved: 'recoveryMoved',
  waits: 'recoveryWaits',
  ready: 'recoveryReady',
} as const;

/** Keeps that a member has to hear of something. The worker writes the letter or the text message. */
export async function notify(
  tx: SystemTransaction,
  memberId: string,
  kind: keyof typeof NOTICES,
  now: Date,
): Promise<void> {
  // Whoever has brought the item has left us.
  if (memberId === NOBODY) return;
  const id = randomUUID();
  await tx.accountNotice.create({ data: { id, memberId, kind, createdAt: now } });
  if (!DONE_BY_TEAM.includes(kind)) await note(tx, kind, memberId);
  await emit(tx, { name: 'account_notice.added', about: id });
}

interface Notice {
  readonly kind: keyof typeof NOTICES;
  readonly createdAt: Date;
  readonly memberId: string;
  readonly member: { readonly language: Language };
}

type Words = Readonly<Record<string, string>>;

/** What stands in what a member hears, as it is now. Nothing if it is no longer true. */
export async function wordsOf(
  tx: SystemTransaction,
  { kind, createdAt, memberId, member: { language } }: Notice,
  now: Date,
): Promise<Words | undefined> {
  switch (kind) {
    case 'leaving':
    case 'death_reported': {
      const departure = await tx.departure.findUnique({ where: { memberId } });
      const isReported = departure?.requestId != null;
      if (!departure || isReported !== (kind === 'death_reported')) return undefined;
      return { day: dayIn(language, departure.dueAt) };
    }
    case 'suspended': {
      const suspension = await suspensionOf(tx, memberId, now);
      return suspension ? aboutSuspension(suspension, language) : undefined;
    }
    case 'suspension_lifted':
      return (await suspensionOf(tx, memberId, now)) ? undefined : {};
    case 'roles_changed':
      return { roles: await rolesOf(tx, memberId, language) };
    case 'item_taken_down':
      return aboutTakedown(tx, { memberId, takenDownAt: createdAt, endedAt: null }, language);
    case 'item_removed':
      return aboutTakedown(tx, { memberId, endedAt: createdAt }, language);
    case 'item_reported':
      return aboutReport(tx, { memberId, hidAt: createdAt }, language);
    case 'app_added':
    case 'app_removed':
    case 'code_used':
    case 'codes_missed':
    case 'codes_renewed':
    case 'passkey_added':
    case 'passkey_removed':
    case 'staying':
      return { left: String(await tx.recoveryCode.count({ where: { memberId } })) };
  }
}

/** The statement of reasons: for how long, what for, how we came to know, and what our team says of it. */
function aboutSuspension({ until, ground, cause, explanation }: Suspension, language: Language) {
  const texts = NEWS[language].suspension;
  const end =
    until === null ? texts.open : fill(texts.until, { day: dayIn(language, new Date(until)) });
  return { until: end, ground: texts.ground[ground], cause: texts.cause[cause], explanation };
}

/**
 * The statement of reasons for an item. The reasons and the letter about them were written down at the same moment.
 * Only the kind and the day say which item it is: its title may hold names, and a removed item has none.
 */
async function aboutTakedown(
  tx: SystemTransaction,
  which: { memberId: string; takenDownAt?: Date; endedAt: Date | null },
  language: Language,
) {
  const found = await tx.itemTakedown.findFirst({
    where: which,
    select: {
      ...{ ground: true, cause: true, explanation: true },
      item: { select: { kind: true, sentAt: true } },
    },
  });
  if (!found?.item.sentAt) return undefined;
  const { ground, cause, explanation, item } = found;
  return {
    what: ITEMS[language][item.kind],
    sent: dayIn(language, found.item.sentAt),
    ground: NEWS[language].suspension.ground[ground],
    cause: NEWS[language].takedown.cause[cause],
    explanation,
  };
}

/** What a report has hidden. That somebody reported it is said, but nothing of who or what they wrote. */
async function aboutReport(
  tx: SystemTransaction,
  which: { memberId: string; hidAt: Date },
  language: Language,
) {
  const found = await tx.report.findFirst({
    where: which,
    select: { item: { select: { kind: true, sentAt: true } } },
  });
  if (!found?.item.sentAt) return undefined;
  return { what: ITEMS[language][found.item.kind], sent: dayIn(language, found.item.sentAt) };
}

async function rolesOf(tx: SystemTransaction, memberId: string, language: Language) {
  const found = await tx.roleGrant.findMany({
    where: { memberId, endedAt: null },
    distinct: ['role'],
    orderBy: { role: 'asc' },
    take: ROLES.length,
    select: { role: true },
  });
  return found.map(({ role }) => ROLE_NAMES[language][role]).join(', ') || NEWS[language].noRole;
}
