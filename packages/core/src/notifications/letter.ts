import { NOTIFICATION_KINDS, TOPIC_OF, type NotificationKind } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { LETTER_PAGES, write, type LetterTools } from '../accounts/letters.ts';
import { stopToken } from '../accounts/tokens.ts';
import { fill } from '../fill.ts';
import { stopAddress } from './stop.ts';
import { paceOf, WISHES } from './wishes.ts';

const WORDS: Readonly<Record<'bg' | 'en', Readonly<Record<NotificationKind, string>>>> = {
  bg: bg.notifications,
  en: en.notifications,
};

/**
 * Sends one letter about everything that was gathered for a member. It only says how many items or suggestions there is
 * news of. What they are called, and who decided, is for the member alone, and a mailbox is read by others too.
 */
export async function tellOfNotifications(id: string, tools: LetterTools): Promise<void> {
  const { database, clock, linkSecret, siteUrl } = tools;
  const round = await database.withSystem('Read what a member is to hear', async (tx) => {
    const found = await tx.notificationRound.findUnique({
      where: { id, toldAt: null },
      select: {
        channel: true,
        member: {
          select: { id: true, email: true, language: true, departure: true, ...WISHES },
        },
      },
    });
    if (found?.channel !== 'email' || !found.member.email || found.member.departure) return;
    const { member } = found;
    // They may have changed their mind since, and what they have seen on the site is no news any more.
    const wanted = NOTIFICATION_KINDS.filter(
      (kind) => paceOf(member, { topic: TOPIC_OF[kind], channel: 'email' }) !== 'never',
    );
    const counts = await tx.notification.groupBy({
      by: ['kind'],
      where: { kind: { in: wanted }, seenAt: null, deliveries: { some: { roundId: id } } },
      _count: true,
      orderBy: { kind: 'asc' },
      take: wanted.length,
    });
    const news = wanted.flatMap((kind) => counts.filter((each) => each.kind === kind));
    return { memberId: member.id, to: found.member.email, language: member.language, news };
  });
  if (!round) return;
  const { memberId, to, language, news } = round;
  if (news.length > 0) {
    const token = stopToken(linkSecret, memberId);
    const pages = LETTER_PAGES[language];
    await write(tools, {
      ...{ id: `${id}.letter`, to, language, kind: 'notifications' },
      words: {
        news: news
          .map(({ kind, _count }) => fill(WORDS[language][kind], { count: String(_count) }))
          .join('\n'),
        page: siteUrl + pages.notifications,
        stop: `${siteUrl}${pages.stopNotifications}#${token}`,
      },
      unsubscribe: stopAddress(siteUrl, token),
    });
  }
  await database.withSystem('Note that a member has heard', (tx) =>
    tx.notificationRound.updateMany({ where: { id }, data: { toldAt: clock.now() } }),
  );
}
