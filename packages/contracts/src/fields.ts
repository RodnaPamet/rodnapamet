import { containsEgn, isEmailAddress } from '@rodnapamet/domain';
import { z } from 'zod';

/** The longest that any mail server takes. */
export const EMAIL_LENGTH = 254;

const LINE = /^[^\p{Cc}\p{Zl}\p{Zp}]+$/u;

export const withoutEgn = (text: string) => !containsEgn(text);

/** In small letters, so that one address is written in one way everywhere. */
export const emailAddress = () =>
  z.string().trim().toLowerCase().max(EMAIL_LENGTH).refine(isEmailAddress);

/** Something short that somebody writes, such as a name. */
export const line = (longest: number) =>
  z.string().trim().max(longest).regex(LINE).refine(withoutEgn);

/** Of the page, and so of the letters that follow. */
export const language = () => z.enum(['bg', 'en']);
