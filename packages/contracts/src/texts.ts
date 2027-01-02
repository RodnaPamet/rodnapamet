import { CORRECTION_STATES, MOST_READ, pageText } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  CORRECTIONS_AT_ONCE,
  decision,
  pageOfItem,
  VERSIONS_AT_ONCE,
  withoutEgn,
} from './fields.ts';

const params = pageOfItem();
const version = () => z.number().int().min(1);
const text = () => z.string().max(MOST_READ);

/** All that is written on the page, without the spaces that nobody sees. */
const writtenText = () => text().overwrite(pageText).refine(withoutEgn);

/** Lines that differ. One of the two sides is empty where lines were only added or only taken out. */
const change = z.object({
  /** How many lines of the text come before them. */
  at: z.number().int().min(0),
  before: z.array(z.string()),
  after: z.array(z.string()),
});

const item = z.object({ id: z.uuid(), title: z.string() });
/** Counted through all the pictures and books of the item. */
const number = z.number().int().min(1);

/** Where one hears what stands on the page: in which part of a recording, from when to when. Null if it is none. */
const sound = () =>
  z.object({
    part: z.number().int().min(1),
    /** How long all of this part is. */
    seconds: z.number().int().min(0),
    from: z.number().int().min(0),
    to: z.number().int().min(0),
  });

export const openText = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/correction',
  summary: 'What is written on a page of a published item, for a member who wants to correct it',
  params,
  response: z.object({
    item: item.extend({
      /** In which language it is written, as far as somebody has said. */
      language: z.string().nullable(),
      /** How many pages it has: all its pictures and books together. */
      pages: number,
    }),
    number,
    /** Of the picture of the page. Of a book it is that of its first page. Of a recording it is 1 by 1, for no picture. */
    size: z.object({ width: z.number().int().min(1), height: z.number().int().min(1) }),
    sound: sound().nullable(),
    /** Grows with every change. */
    version: version(),
    text: text(),
    /** Whether somebody has compared all of it with the picture or the recording. */
    isChecked: z.boolean(),
    /** Whether a correction by whoever asks takes effect at once. If not, somebody reads it first. */
    takesEffect: z.boolean(),
    /** Whether whoever asks may decide about corrections here and bring older versions back. */
    canDecide: z.boolean(),
    /** The last correction of this page by whoever asks. */
    own: z
      .object({
        state: z.enum(CORRECTION_STATES),
        sentAt: z.iso.datetime(),
        /** Why it was declined. */
        reason: z.string().nullable(),
        /** The text with it, while it waits. Null if somebody else has changed the same lines since. */
        text: text().nullable(),
      })
      .nullable(),
  }),
});

/**
 * Of a page there is one correction by the same member that waits: a new one takes its place. A conflict means that
 * somebody else has changed the same lines since the page was opened.
 */
export const correctText = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/pages/{number}/corrections',
  summary: 'Corrects what is written on a page of a published item',
  params,
  body: z.object({
    /** The version that was on the screen. */
    version: version(),
    text: writtenText(),
    /** Whether whoever sends it has compared the whole page with its picture or with the recording. */
    isWhole: z.boolean(),
  }),
  response: z.object({ state: z.enum(['waiting', 'accepted']) }),
});

/** Those for which whoever asks may decide: all, or those about the settlements that they look after. */
export const listTextCorrections = defineContract({
  method: 'GET',
  path: '/api/v1/archive/text-corrections',
  summary: 'Lists the corrections of texts that wait for a decision, for those who may decide',
  query: z.object({
    /** From the answer before: goes on from there. */
    after: z.uuid().optional(),
  }),
  response: z.object({
    corrections: z
      .array(
        z.object({
          id: z.uuid(),
          item,
          number,
          sound: sound().nullable(),
          sentAt: z.iso.datetime(),
          changes: z.array(change),
          /** Whether the member has compared the whole page with its picture or with the recording. */
          isWhole: z.boolean(),
          /** Whether these lines still are as they were. If not, it can only be declined. */
          fits: z.boolean(),
          isYours: z.boolean(),
          /** Who wrote it. Only for our team: whoever looks after a village knows the people there. */
          member: z.uuid().nullable(),
        }),
      )
      .max(CORRECTIONS_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** Also those that are decided. Without the title and the lines if nobody can see the item at the moment. */
export const listOwnTextCorrections = defineContract({
  method: 'GET',
  path: '/api/v1/account/text-corrections',
  summary: 'Lists the corrections of texts that this member has sent, with what became of them',
  query: z.object({
    /** From the answer before: goes on from there. */
    after: z.uuid().optional(),
  }),
  response: z.object({
    corrections: z
      .array(
        z.object({
          id: z.uuid(),
          about: z
            .object({ item, number, sound: sound().nullable(), changes: z.array(change) })
            .nullable(),
          /** Whether the whole page is checked with it. Then there can be no changes at all. */
          isWhole: z.boolean(),
          sentAt: z.iso.datetime(),
          state: z.enum(CORRECTION_STATES),
          decidedAt: z.iso.datetime().nullable(),
          /** Why it was declined. */
          reason: z.string().nullable(),
        }),
      )
      .max(CORRECTIONS_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** A conflict means that somebody else was faster, or that these lines have changed. */
export const decideTextCorrection = defineContract({
  method: 'POST',
  path: '/api/v1/archive/text-corrections/{id}/decision',
  summary: 'Puts a correction into the text of a page, or declines it, for those who may decide',
  params: z.object({ id: z.uuid() }),
  body: decision(),
  response: z.object({}),
});

export const listTextVersions = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/versions',
  summary: 'Lists the versions of the text of a page, the latest first, for those who may decide',
  params,
  query: z.object({
    /** From the answer before: goes on with what is older. */
    before: z.coerce.number<string>().int().min(1).optional(),
  }),
  response: z.object({
    versions: z
      .array(
        z.object({
          number: version(),
          /** Null for the first one, which a program has read. */
          madeAt: z.iso.datetime().nullable(),
          isChecked: z.boolean(),
          /** The older version that was brought back. */
          restored: version().nullable(),
          /** What differs from the version before. */
          changes: z.array(change),
          /** Whose correction it is. Only for our team, and only as long as they are a member. */
          member: z.uuid().nullable(),
        }),
      )
      .max(VERSIONS_AT_ONCE),
    /** Null at the end. */
    next: version().nullable(),
  }),
});

/** A conflict means that the text has changed since, or already says the same. */
export const restoreText = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/pages/{number}/restorations',
  summary: 'Brings an older version of the text of a page back, for those who may decide',
  params,
  body: z.object({
    number: version(),
    /** The version that was on the screen. */
    version: version(),
  }),
  response: z.object({}),
});

export type OpenedText = z.output<typeof openText.response>;
export type TextWish = z.output<typeof correctText.body>;
export type TextAnswer = z.output<typeof correctText.response>;
export type TextCorrectionsWish = z.output<typeof listTextCorrections.query>;
export type OwnTextCorrections = z.output<typeof listOwnTextCorrections.response>;
export type WaitingTextCorrections = z.output<typeof listTextCorrections.response>;
export type TextVersionsWish = z.output<typeof listTextVersions.query>;
export type TextVersions = z.output<typeof listTextVersions.response>;
export type TextRestoration = z.output<typeof restoreText.body>;
