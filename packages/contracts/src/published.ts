import { LONGEST_SEARCH, MOST_READ, PICTURE_NAMES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, wayToFile } from './contract.ts';
import { line, pageOfItem, PAGES_FOUND_AT_ONCE } from './fields.ts';

/**
 * Leads to a picture of an item that everybody can see. If the picture is so small that there is no copy of this name,
 * it leads to the largest one, so nobody has to know its size.
 */
export const showPage = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/views/{name}',
  summary: 'Leads to the picture of a page of a published item',
  params: pageOfItem().extend({ name: z.enum(PICTURE_NAMES) }),
  response: wayToFile,
  status: 307,
});

/** A program has read it, and people have put right what they have found. */
export const readPage = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/text',
  summary: 'Gives what is written on a page of a published item',
  params: pageOfItem(),
  response: z.object({
    /** Null if nobody has read the page yet. Empty if nothing is written on it. */
    text: z.string().max(MOST_READ).nullable(),
    /** Whether a program is still going to read it. */
    isAwaited: z.boolean(),
    /** Whether somebody has compared all of it with the picture. If not, there can be mistakes in it. */
    isChecked: z.boolean(),
  }),
});

/** The end of a word may be missing. Old and new spelling find each other. */
export const searchPages = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/search',
  summary: 'Finds the pages of a published item on which all these words stand',
  params: pageOfItem().pick({ id: true }),
  query: z.object({
    typed: line(LONGEST_SEARCH).min(1),
    /** The last page of the answer before. */
    after: pageOfItem().shape.number.optional(),
  }),
  response: z.object({
    /** On how many pages of the whole item they stand. */
    count: z.number().int().min(0),
    /** In the order of the book. */
    pages: z
      .array(
        z.object({
          number: z.number().int().min(1),
          /** The place where most of the words stand together, one part after another. */
          extract: z.array(z.object({ text: z.string(), isFound: z.boolean() })),
        }),
      )
      .max(PAGES_FOUND_AT_ONCE),
    /** What to send as "after" for the next pages. Null if these are the last. */
    next: z.number().int().min(1).nullable(),
    /** Whether a program is still going to read some of the pages. */
    isAwaited: z.boolean(),
  }),
});

export type PagesFound = z.infer<(typeof searchPages)['response']>;
export type PageText = z.infer<(typeof readPage)['response']>;
