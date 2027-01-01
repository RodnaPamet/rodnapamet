import { MOST_READ, PICTURE_NAMES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, wayToFile } from './contract.ts';

/** The pages of all books and all pictures of an item are counted together. No item comes near to this number. */
const MOST_NUMBER = 1_000_000;

const page = { id: z.uuid(), number: z.coerce.number<string>().int().min(1).max(MOST_NUMBER) };

/**
 * Leads to a picture of an item that everybody can see. If the picture is so small that there is no copy of this name,
 * it leads to the largest one, so nobody has to know its size.
 */
export const showPage = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/views/{name}',
  summary: 'Leads to the picture of a page of a published item',
  params: z.object({ ...page, name: z.enum(PICTURE_NAMES) }),
  response: wayToFile,
  status: 307,
});

/** A program has read it, so there can be mistakes in it. */
export const readPage = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/text',
  summary: 'Gives what is written on a page of a published item',
  params: z.object(page),
  response: z.object({
    /** Null if nobody has read the page yet. Empty if nothing is written on it. */
    text: z.string().max(MOST_READ).nullable(),
    /** Whether a program is still going to read it. */
    isAwaited: z.boolean(),
  }),
});

export type PageText = z.infer<(typeof readPage)['response']>;
