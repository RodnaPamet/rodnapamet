import { containsEgn, isEmailAddress, PASSWORD_LENGTH } from '@rodnapamet/domain';
import { z } from 'zod';

/** The longest that any mail server takes. */
export const EMAIL_LENGTH = 254;
/** What the forms for accounts take. The pages say so before somebody sends one. */
export const ACCOUNT_LIMITS = { email: EMAIL_LENGTH, password: PASSWORD_LENGTH } as const;

const LINE = /^[^\p{Cc}\p{Zl}\p{Zp}]+$/u;

export const withoutEgn = (text: string) => !containsEgn(text);

/** In small letters, so that one address is written in one way everywhere. */
export const emailAddress = () =>
  z.string().trim().toLowerCase().max(EMAIL_LENGTH).refine(isEmailAddress).refine(withoutEgn);

/** Something short that somebody writes, such as a name. */
export const line = (longest: number) =>
  z.string().trim().max(longest).regex(LINE).refine(withoutEgn);

/** Of the page, and so of the letters that follow. */
export const language = () => z.enum(['bg', 'en']);
