import type { NewNotificationWishes, NotificationWishes } from '@rodnapamet/contracts';
import type { Database, ViewerTransaction } from '@rodnapamet/db';
import {
  CHANNELS,
  NOTIFICATION_TOPICS,
  USUAL_HOURS,
  USUAL_PACES,
  type Channel,
  type Member,
  type NotificationTopic,
  type Pace,
  type QuietHours,
} from '@rodnapamet/domain';

type Viewing = Pick<Database, 'withViewer'>;

interface Subject {
  readonly topic: NotificationTopic;
  readonly channel: Channel;
}

/** What to read about a member in order to know when they want to hear of something. */
export const WISHES = {
  notificationWishes: { select: { topic: true, channel: true, pace: true }, take: 10 },
  quietHours: { select: { timeZone: true, fromHour: true, untilHour: true } },
} as const;

interface Wishes {
  readonly notificationWishes: readonly (Subject & { readonly pace: Pace })[];
  readonly quietHours: {
    readonly timeZone: string;
    readonly fromHour: number;
    readonly untilHour: number;
  } | null;
}

/** What they have chosen, or what is usual. */
export const paceOf = ({ notificationWishes }: Wishes, { topic, channel }: Subject): Pace =>
  notificationWishes.find((wish) => wish.topic === topic && wish.channel === channel)?.pace ??
  USUAL_PACES[channel];

export const hoursOf = ({ quietHours }: Wishes): QuietHours =>
  quietHours === null
    ? USUAL_HOURS
    : {
        timeZone: quietHours.timeZone,
        from: quietHours.fromHour,
        until: quietHours.untilHour,
      };

type Wish = Subject & { readonly pace: Pace };

/** Writes down what a member has chosen. It is for what happens from now on, and for letters that have not gone yet. */
export async function keepWishes(
  tx: Pick<ViewerTransaction, 'notificationWish'>,
  memberId: string,
  wishes: readonly Wish[],
): Promise<void> {
  for (const { topic, channel, pace } of wishes) {
    await tx.notificationWish.upsert({
      where: { memberId_topic_channel: { memberId, topic, channel } },
      create: { memberId, topic, channel, pace },
      update: { pace },
    });
  }
}

/** What a member has chosen, with what is usual in the places where they have said nothing. */
export const wishesOf = (viewer: Member, database: Viewing): Promise<NotificationWishes> =>
  database.withViewer(viewer, async (tx) => {
    const { id } = viewer;
    const member = await tx.member.findUniqueOrThrow({
      where: { id },
      select: { email: true, ...WISHES },
    });
    return {
      wishes: NOTIFICATION_TOPICS.flatMap((topic) =>
        CHANNELS.map((channel) => ({ topic, channel, pace: paceOf(member, { topic, channel }) })),
      ),
      quietHours: hoursOf(member),
      hasEmail: member.email !== null,
      phones: await tx.pushDevice.count({ where: { memberId: id } }),
    };
  });

export const setWishes = (
  viewer: Member,
  { wishes, quietHours }: NewNotificationWishes,
  database: Viewing,
): Promise<void> =>
  database.withViewer(viewer, async (tx) => {
    const { id } = viewer;
    await keepWishes(tx, id, wishes);
    if (!quietHours) return;
    const { timeZone, from: fromHour, until: untilHour } = quietHours;
    const hours = { timeZone, fromHour, untilHour };
    await tx.quietHours.upsert({
      where: { memberId: id },
      create: { memberId: id, ...hours },
      update: hours,
    });
  });
