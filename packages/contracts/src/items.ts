import {
  FILES_OF,
  CONSENT_WAYS,
  DECLARED,
  GIVERS_AT_ONCE,
  ITEM_STATES,
  MENTION_ROLES,
  MENTIONED_NAME,
  MOST_FILES,
  MOST_MENTIONS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { ITEMS_AT_ONCE, line, settlement, year } from './fields.ts';
import { covered, decided, facts, file, hiddenPlaces, interview, position, told } from './told.ts';

const wish = z.object({
  /** Of somebody who was named before. */
  id: z.uuid().optional(),
  role: z.enum(MENTION_ROLES),
  name: line(MENTIONED_NAME.max).min(MENTIONED_NAME.min),
  declared: z.enum(DECLARED),
  bornIn: year().nullable(),
  diedIn: year().nullable(),
  position: position.nullable(),
});

const state = z.enum(ITEM_STATES).exclude(['removed']);

const oneItem = z.object({ id: z.uuid() });

export const beginItem = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items',
  summary: 'Begins a draft of something for the archive',
  body: z.object({
    kind: facts.kind,
    /** Whoever begins on the page of a place does not have to name it once more. */
    settlement: settlement().optional(),
  }),
  response: oneItem,
  status: 201,
});

export const listOwnItems = defineContract({
  method: 'GET',
  path: '/api/v1/account/items',
  summary: 'What the member has brought or begun to bring, the last change first',
  query: z.object({
    after: z.uuid().optional(),
    /** Only what has not been sent yet, or only what has. */
    only: z.enum(['drafts', 'sent']).optional(),
  }),
  response: z.object({
    items: z
      .array(
        z.object({
          ...{ id: z.uuid(), kind: facts.kind, title: z.string().nullable(), state },
          changedAt: z.iso.datetime(),
          /** The file that stands for the item. */
          first: file.nullable(),
          /** How often somebody has looked at it since it is public. Nobody can learn who. */
          views: z.int().min(0),
        }),
      )
      .max(ITEMS_AT_ONCE)
      .readonly(),
    next: z.uuid().nullable(),
  }),
});

const count = z.int().min(0);

export const sumUpOwnItems = defineContract({
  method: 'GET',
  path: '/api/v1/account/archive',
  summary: 'How much the member has brought, and how often others have looked at it',
  response: z.object({
    drafts: count,
    /** What we still have to look at. */
    waiting: count,
    published: count,
    hidden: count,
    views: count,
  }),
});

export const openOwnItem = defineContract({
  method: 'GET',
  path: '/api/v1/account/items/{id}',
  summary: 'All that the member has told of an item of theirs, with its files',
  params: oneItem,
  response: z.object({
    state,
    changedAt: z.iso.datetime(),
    ...told,
    /** The consent of whoever has given it to you. Nothing if it is your own. */
    giver: z.uuid().nullable(),
    /** Whom you can name as its giver, the last one first. A giver who is not here has taken their consent back. */
    givers: z
      .array(
        z.object({
          ...{ id: z.uuid(), way: z.enum(CONSENT_WAYS), givenAt: z.iso.datetime() },
        }),
      )
      .max(GIVERS_AT_ONCE + 1)
      .readonly(),
    /** What we have decided about it last. */
    decision: decided.nullable(),
    covered,
    interview: interview
      .extend({
        /** The files of which something is written down, or a program is at it. */
        written: z.array(z.uuid()).max(FILES_OF.audio.most).readonly(),
        /** Whether we have a program that can write down what is said. */
        hasProgram: z.boolean(),
      })
      .nullable(),
  }),
});

export const keepDraft = defineContract({
  method: 'PUT',
  path: '/api/v1/archive/items/{id}',
  summary: 'Keeps what has been told of a draft so far. What is missing is deleted',
  params: oneItem,
  body: z.object({
    ...facts,
    mentions: z.array(wish).max(MOST_MENTIONS).readonly(),
    /**
     * What nobody else shall see in the pictures. Without this list everything stays hidden that is hidden. With it
     * nothing is in the pictures that are not in it.
     */
    hidden: z
      .array(z.object({ file: z.uuid(), places: hiddenPlaces }))
      .max(MOST_FILES)
      .readonly()
      .optional(),
    /** Whoever has given it to you, by the number of their consent. If this is missing, it stays as it is. */
    giver: z.uuid().nullable().optional(),
  }),
  response: z.object({}),
});

export const orderFiles = defineContract({
  method: 'PUT',
  path: '/api/v1/archive/items/{id}/order',
  summary: 'Puts the files of a draft in another order, once all of them are checked',
  params: oneItem,
  body: z.object({ files: z.array(z.uuid()).min(1).max(MOST_FILES).readonly() }),
  response: z.object({}),
});

export const sendItem = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/sending',
  summary: 'Hands a finished draft over, for the archive',
  params: oneItem,
  response: z.object({}),
  status: 202,
});

export const takeItemBack = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/return',
  summary: 'Makes a draft again of something that was sent or published',
  params: oneItem,
  response: z.object({}),
});

export const removeItem = defineContract({
  method: 'DELETE',
  path: '/api/v1/archive/items/{id}',
  summary: 'Removes something from the archive for good',
  params: oneItem,
  response: z.object({}),
});

export type OwnItemPage = z.output<(typeof openOwnItem)['response']>;
export type OwnItemsInSum = z.output<(typeof sumUpOwnItems)['response']>;
export type OwnItemsPage = z.output<(typeof listOwnItems)['response']>;
export type DraftWish = z.input<(typeof keepDraft)['body']>;
