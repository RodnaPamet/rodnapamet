import type { NotificationsPage } from '@rodnapamet/contracts';

export type NewsPages = Readonly<
  Record<'tell' | 'interview' | 'shown' | 'correction' | 'missing' | 'steward', string>
>;

type News = Pick<NotificationsPage['notifications'][number], 'kind' | 'item' | 'settlement'>;

/** The page on which the member reads more of it, or nothing if what it is about is gone. */
export function whereItLeads(
  { kind, item, settlement }: News,
  pages: NewsPages,
): string | undefined {
  if (item) {
    if (item.isPublished) return `${pages.shown}/${item.id}`;
    if (!item.isOwn) return undefined;
    return `${item.kind === 'audio' ? pages.interview : pages.tell}#${item.id}`;
  }
  if (!settlement) return undefined;
  if (kind === 'place_added' || kind === 'place_declined') return pages.missing;
  return `${kind === 'steward_declined' ? pages.steward : pages.correction}#${settlement.id}`;
}
