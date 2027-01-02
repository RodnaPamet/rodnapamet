import type { NewNotificationWishes, PushPhone } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as notifications from '@rodnapamet/core/notifications';
import type { SignedIn } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const listNotifications = (member: Member, after: string | undefined) =>
  notifications.listNotifications(member, after, openedDatabase());

export const haveSeen = (member: Member, last: string) =>
  notifications.haveSeen(member, last, tools());

export const wishesOf = (member: Member) => notifications.wishesOf(member, openedDatabase());

export const setWishes = (member: Member, wishes: NewNotificationWishes) =>
  notifications.setWishes(member, wishes, openedDatabase());

export const rememberPhone = (who: SignedIn, phone: PushPhone) =>
  notifications.rememberPhone(who, phone, tools());

export const stopLetters = (token: string) =>
  notifications.stopLetters(token, { ...tools(), linkSecret: settings().linkSecret });
