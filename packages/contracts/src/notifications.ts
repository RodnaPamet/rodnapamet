import {
  CHANNELS,
  isTimeZone,
  NOTIFICATION_TOPICS,
  PACES,
  PUSH_PLATFORMS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { letterToken, NOTIFICATIONS_AT_ONCE, settlement } from './fields.ts';

/** Kinds, topics and the like are plain words in answers. There will be more, and an old app passes over a new one. */
const word = z.string().max(40);

export const listNotifications = defineContract({
  method: 'GET',
  path: '/api/v1/account/notifications',
  summary: 'What has happened to what the member has brought or suggested, the newest first',
  query: z.object({ after: z.uuid().optional() }),
  response: z.object({
    notifications: z
      .array(
        z.object({
          ...{ id: z.uuid(), kind: word, topic: word, at: z.iso.datetime(), isNew: z.boolean() },
          item: z
            .object({
              id: z.uuid(),
              /** Null if it has none yet, or if the member may not see the item any more. */
              title: z.string().nullable(),
              /** photo, document, book, audio. Null where the title is null because it is gone. */
              kind: word.nullable(),
              ...{ isPublished: z.boolean(), isOwn: z.boolean() },
            })
            .nullable(),
          settlement: z.object({ id: settlement(), name: z.string() }).nullable(),
        }),
      )
      .max(NOTIFICATIONS_AT_ONCE)
      .readonly(),
    next: z.uuid().nullable(),
  }),
});

export const seeNotifications = defineContract({
  method: 'PUT',
  path: '/api/v1/account/notifications/seen',
  summary: 'Notes that the member has seen everything up to this notification',
  body: z.object({ last: z.uuid() }),
  response: z.object({}),
});

const hour = z.int().min(0).max(23);

export const getNotificationWishes = defineContract({
  method: 'GET',
  path: '/api/v1/account/notification-wishes',
  summary: 'What the member wants to hear of, how often, and when not',
  response: z.object({
    wishes: z
      .array(z.object({ topic: word, channel: word, pace: word }))
      .max(100)
      .readonly(),
    /** Nothing is sent from the one hour until the other. The same hour twice means that there are none. */
    quietHours: z.object({ timeZone: z.string(), from: hour, until: hour }),
    /** Without an address nobody gets letters. */
    hasEmail: z.boolean(),
    /** On how many telephones they are signed in that can show our messages. */
    phones: z.int(),
  }),
});

export const setNotificationWishes = defineContract({
  method: 'PUT',
  path: '/api/v1/account/notification-wishes',
  summary: 'Changes what the member wants to hear of. What is not named stays as it is',
  body: z.object({
    wishes: z
      .array(
        z.object({
          topic: z.enum(NOTIFICATION_TOPICS),
          channel: z.enum(CHANNELS),
          pace: z.enum(PACES),
        }),
      )
      .max(NOTIFICATION_TOPICS.length * CHANNELS.length),
    quietHours: z
      .object({
        timeZone: z.string().max(64).refine(isTimeZone, 'unknown_time_zone'),
        ...{ from: hour, until: hour },
      })
      .optional(),
  }),
  response: z.object({}),
});

export const registerPhone = defineContract({
  method: 'PUT',
  path: '/api/v1/account/phone',
  summary: 'Remembers the telephone on which the member is signed in, for messages',
  body: z.object({
    platform: z.enum(PUSH_PLATFORMS),
    token: z.string().regex(/^[\w:.-]{10,4096}$/u),
  }),
  response: z.object({}),
});

export const stopNotifications = defineContract({
  method: 'POST',
  path: '/api/v1/notifications/stop',
  // Mail programs send a form here that says nothing more, so there is no body to check.
  summary:
    'Ends the letters about items and suggestions, with the link that stands in each of them',
  query: z.object({ token: letterToken() }),
  response: z.object({}),
});

export type NotificationsPage = z.output<typeof listNotifications.response>;
export type NotificationWishes = z.output<typeof getNotificationWishes.response>;
export type NewNotificationWishes = z.output<typeof setNotificationWishes.body>;
export type PushPhone = z.output<typeof registerPhone.body>;
