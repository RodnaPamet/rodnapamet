/**
 * What a member can hear of besides the safety of the account, and the topic under which they find it. A new kind comes
 * at the end: the apps that people already have pass over what they do not know.
 */
export const TOPIC_OF = {
  item_published: 'items',
  item_sent_back: 'items',
  item_unreadable: 'items',
  item_hidden: 'items',
  draft_ending: 'items',
  text_corrected: 'items',
  correction_accepted: 'suggestions',
  correction_declined: 'suggestions',
  text_correction_accepted: 'suggestions',
  text_correction_declined: 'suggestions',
  place_added: 'suggestions',
  place_declined: 'suggestions',
  steward_declined: 'suggestions',
  person_recognised: 'items',
  recognition_accepted: 'suggestions',
  recognition_declined: 'suggestions',
} as const;

export type NotificationKind = keyof typeof TOPIC_OF;
export type NotificationTopic = (typeof TOPIC_OF)[NotificationKind];

export const NOTIFICATION_KINDS = Object.keys(TOPIC_OF) as readonly NotificationKind[];
export const NOTIFICATION_TOPICS = ['items', 'suggestions'] as const satisfies NotificationTopic[];

/** The ways in which we can tell somebody who is not on the site. */
export const CHANNELS = ['email', 'push'] as const;
export type Channel = (typeof CHANNELS)[number];

/** The telephones to which Apple and Google bring our messages. */
export const PUSH_PLATFORMS = ['ios', 'android'] as const;

export const PACES = ['at_once', 'daily', 'never'] as const;
export type Pace = (typeof PACES)[number];

/** How often those hear of something who have not said anything. Thirty photographs are one letter. */
export const USUAL_PACES: Readonly<Record<Channel, Pace>> = { email: 'daily', push: 'at_once' };

export const kindsOf = (topic: NotificationTopic): NotificationKind[] =>
  NOTIFICATION_KINDS.filter((kind) => TOPIC_OF[kind] === topic);

/** How long the news stay on the list of a member. */
export const NOTIFICATION_DAYS = 365;
