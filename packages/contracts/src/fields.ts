import {
  bulgarianMobile,
  CHAPTER_TITLE,
  containsEgn,
  isEmailAddress,
  MOST_CHAPTERS,
  MOST_MUTED,
  MOST_SESSIONS,
  PASSWORD_LENGTH,
  QUESTIONS,
  readSlipCode,
  REASON_LENGTH,
  RETURN_WORDS,
  SUSPENSION_CAUSES,
  SUSPENSION_GROUNDS,
} from '@rodnapamet/domain';
import { z } from 'zod';

/** The longest that any mail server takes. */
export const EMAIL_LENGTH = 254;
/** With all that people write between the digits. */
const PHONE_LENGTH = 40;
/** What the forms for accounts take. The pages say so before somebody sends one. */
export const ACCOUNT_LIMITS = {
  email: EMAIL_LENGTH,
  password: PASSWORD_LENGTH,
  phone: PHONE_LENGTH,
  /** Of a member, as others see it. */
  name: 100,
  /** Of the code that we send to a telephone. */
  code: 6,
} as const;

const LINE = /^[^\p{Cc}\p{Zl}\p{Zp}]+$/u;
const LINES = /^(?:[^\p{Cc}]|[\t\n\r])+$/u;

export const withoutEgn = (text: string) => !containsEgn(text);

/** In small letters, so that one address is written in one way everywhere. */
export const emailAddress = () =>
  z.string().trim().toLowerCase().max(EMAIL_LENGTH).refine(isEmailAddress).refine(withoutEgn);

/** To which a text message can go, written as in +359881234567. */
export const mobileNumber = () =>
  z
    .string()
    .max(PHONE_LENGTH)
    .overwrite((text) => bulgarianMobile(text) ?? '')
    .refine((number) => number !== '');

/** One that somebody chooses. The server also refuses those that are easy to guess. */
export const newPassword = () => z.string().min(PASSWORD_LENGTH.min).max(PASSWORD_LENGTH.max);

/** From a text message or a letter. Telephones show it in two groups, and so do people type it. */
export const shortCode = () =>
  z
    .string()
    .max(20)
    .overwrite((text) => text.replaceAll(/\s/gu, ''))
    .regex(new RegExp(`^\\d{${ACCOUNT_LIMITS.code}}$`, 'u'));

/** From the slip that somebody without an account got with their consent. */
export const slipCode = () =>
  z
    .string()
    .max(40)
    .overwrite((text) => readSlipCode(text) ?? '')
    .refine((digits) => digits !== '');

/** Something short that somebody writes, such as a name. */
export const line = (longest: number) =>
  z.string().trim().max(longest).regex(LINE).refine(withoutEgn);

/** What members are called here. */
export const memberName = () => line(ACCOUNT_LIMITS.name);

/** A text of any number of lines. */
export const lines = (longest: number) =>
  z.string().trim().max(longest).regex(LINES).refine(withoutEgn);

/** Many entries of the record come in one answer, but not all. */
export const ACTS_AT_ONCE = 50;

/** How many corrections of pages come in one answer, and how many versions of one page. */
export const CORRECTIONS_AT_ONCE = 20;
export const VERSIONS_AT_ONCE = 20;

/** How many pages of a book come in one answer when somebody looks for words in it. */
export const PAGES_FOUND_AT_ONCE = 10;

/** How many of their items a member sees at once. */
export const ITEMS_AT_ONCE = 20;

/** How many items that wait for a review our team sees at once, and how many decisions about one of them. */
export const REVIEWS_AT_ONCE = 20;

/** How many reports about items come in one answer. */
export const REPORTS_AT_ONCE = 50;
export const NOTIFICATIONS_AT_ONCE = 30;
export const DEATHS_AT_ONCE = 50;

/** How many recognised people come in one answer. */
export const RECOGNITIONS_AT_ONCE = 20;

/** What waits for a review: what is new, and what nobody sees any more until we have decided about it. */
export const WAITING = ['new', 'hidden'] as const;

/** How many pages of an item with somebody's personal number on them come in one answer. */
export const PAGES_WITH_NUMBERS = 100;

/** How many of those who want to become a steward come in one answer. */
export const APPLICATIONS_AT_ONCE = 20;

/** How many of the places that members miss come in one answer. */
export const MISSING_AT_ONCE = 20;

/** How many lost accounts our team reads about at once. */
export const RECOVERIES_AT_ONCE = 50;

/** Of what our team reads and writes about requests for personal data. */
export const REQUEST_LIMITS = {
  atOnce: 50,
  because: 1000,
  answer: 4000,
  /** A name in a request can fit several people, but not many. */
  accounts: 100,
  others: 100,
} as const;

const NUMBER = /\+?\d(?:[\s\-/.()]*\d){8,}/gu;

/** Whether a text says how to write to somebody or call them. */
const namesContact = (text: string) =>
  /[^\s@]@[^\s@]/u.test(text) ||
  (text.match(NUMBER) ?? []).some((number) => bulgarianMobile(number) !== undefined);

/**
 * Why somebody of our team does something. It stays for years, also when the member has long gone, so it
 * names a request or an account by its number, and never a person.
 */
export const reason = () =>
  line(REASON_LENGTH.max)
    .min(REASON_LENGTH.min)
    .refine((text) => !namesContact(text));

/** What whoever has looked at an item tells its contributor, when it goes back to them. */
export const returnWords = () =>
  lines(RETURN_WORDS.max)
    .min(RETURN_WORDS.min)
    .refine((text) => !namesContact(text));

/** What becomes of a correction. */
export const decision = () =>
  z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('accept') }),
    /** The member reads why. */
    z.object({ decision: z.literal('decline'), reason: reason() }),
  ]);

/** The pages of all books and all pictures of an item are counted together. No item comes near to this number. */
const MOST_NUMBER = 1_000_000;

/** Where a page of an item is. */
export const pageOfItem = () =>
  z.object({
    id: z.uuid(),
    number: z.coerce.number<string>().int().min(1).max(MOST_NUMBER),
  });

/** From the link in a letter. It stands behind the # of the address, which browsers send nowhere. */
export const letterToken = () => z.string().regex(/^[\w-]{64}$/u);

/** Of the page, and so of the letters that follow. */
export const language = () => z.enum(['bg', 'en']);

export const provider = () => z.enum(['google', 'apple']);

/** Goes with the browser to Google or Apple and comes back: where it went, the language, and a seal. */
export const visitState = () => z.string().regex(/^(?:google|apple)\.(?:bg|en)\.[\w-]{43}$/u);

/** What such a state says openly. Whether we have written it, only its seal can tell. */
export function visitOf(state: string) {
  const [where, tongue] = state.split('.');
  return { provider: provider().parse(where), language: language().parse(tongue) };
}

/** When the account goes, and everything in it. Null if its member has not asked for that. */
export const leavesAt = () => z.iso.datetime().nullable();

/** Why an account is closed for some time, for its member to read. Null if it is not. */
export const suspension = () =>
  z
    .object({
      since: z.iso.datetime(),
      /** Null if it lasts until our team ends it. */
      until: z.iso.datetime().nullable(),
      ground: z.enum(SUSPENSION_GROUNDS),
      cause: z.enum(SUSPENSION_CAUSES),
      explanation: z.string(),
    })
    .nullable();

/** The devices on which a member is signed in, the one used last first. */
export const openSessions = () =>
  z
    .array(
      z.object({
        id: z.uuid(),
        kind: z.enum(['web', 'app']),
        /** Such as "Firefox, Windows". Empty if we do not know it. */
        device: z.string(),
        /** Whether it is the one that asks. */
        isCurrent: z.boolean(),
        createdAt: z.iso.datetime(),
        lastUsedAt: z.iso.datetime(),
      }),
    )
    .max(MOST_SESSIONS);

export const settlement = () => z.string().regex(/^[1-9]\d{0,8}$/u);

export const year = () => z.int().min(1).max(9999);

/** Which wording of a consent somebody has read. It grows by one whenever we have to ask in other words. */
export const textVersion = () => z.number().int().min(1).max(1000);

/** The largest file that we take is shorter in any case. */
const second = () => z.int().min(0).max(1_000_000);

/** From each of these places on, a recording is about something else. */
export const chapters = () =>
  z
    .array(
      z.object({
        /** An interview can come in several files. */
        file: z.uuid(),
        second: second(),
        /** Which question is answered here, from 1. Only when somebody answers the questions about values. */
        question: z.int().min(1).max(QUESTIONS).nullable(),
        /** Needed without a question. */
        title: line(CHAPTER_TITLE).min(1).nullable(),
      }),
    )
    .max(MOST_CHAPTERS)
    .readonly();

/** Where in a recording somebody can be heard, in seconds. */
export const heardAt = () => z.object({ file: z.uuid(), from: second(), to: second() });

/** Moments of a recording that are silent for everybody but its contributor, in seconds. */
export const mutedMoments = () =>
  z
    .array(z.object({ from: second(), to: second() }))
    .max(MOST_MUTED)
    .readonly();
