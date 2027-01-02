import * as archive from '@rodnapamet/core/archive';
import { systemClock } from '@rodnapamet/core/clock';
import type { Member, Viewer } from '@rodnapamet/domain';
import { links } from './archive.ts';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const shareItem = (member: Member, id: string) => archive.shareItem(member, id, tools());

export const listLinks = async (member: Member, id: string) => {
  const made = await archive.listLinks(member, id, tools());
  return {
    links: made.map(({ madeAt, endsAt, openedAt, ...link }) => ({
      ...link,
      ...{ madeAt: madeAt.toISOString(), endsAt: endsAt.toISOString() },
      openedAt: openedAt?.toISOString() ?? null,
    })),
  };
};

export const withdrawLink = (member: Member, item: string, link: string) =>
  archive.withdrawLink(member, { item, link }, tools());

export const openLink = async (member: Member, token: string) => ({
  id: await archive.openLink(member, token, tools()),
});

export const lookThrough = (member: Member, link: string) =>
  archive.lookThrough(member, link, tools());

export const wayToSharedPage = (
  member: Member,
  page: Parameters<typeof archive.wayToSharedPage>[1],
) => archive.wayToSharedPage(member, page, { ...tools(), links: links() });

export const wayToSharedSound = (
  member: Member,
  part: Parameters<typeof archive.wayToSharedSound>[1],
) => archive.wayToSharedSound(member, part, { ...tools(), links: links() });

export const countVisit = (viewer: Viewer, id: string) => archive.countVisit(viewer, id, tools());
