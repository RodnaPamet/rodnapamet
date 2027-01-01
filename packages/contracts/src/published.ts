import {
  LONGEST_SEARCH,
  MOST_IN_MANIFEST,
  MOST_READ,
  PICTURE_NAMES,
  TYPE_OF_MANIFEST,
} from '@rodnapamet/domain';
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

/** Leads to what everybody can hear. The parts are counted from 1, as the page of the recording names them. */
export const playPart = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/parts/{number}/sound',
  summary: 'Leads to the sound of a part of a published recording',
  params: pageOfItem(),
  response: wayToFile,
  status: 307,
});

/**
 * A program has read it or has listened to it, or the contributor of a recording has written it down, and people have
 * put right what they have found. A page of a recording is ten minutes of it, and its lines can begin with when they are said.
 */
export const readPage = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/pages/{number}/text',
  summary:
    'Gives what is written on a page of a published item, or said in ten minutes of a recording',
  params: pageOfItem(),
  response: z.object({
    /** Null if nobody has read the page yet. Empty if nothing is written on it. */
    text: z.string().max(MOST_READ).nullable(),
    /** Whether a program is still going to read it. */
    isAwaited: z.boolean(),
    /** Whether a program has written it. People may have put something right in it since. */
    isByProgram: z.boolean(),
    /** Whether somebody has compared all of it with the picture or the recording. If not, it can have mistakes. */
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
          /** From where one hears it in a recording: in which part, and at which second. */
          moment: z
            .object({ part: z.number().int().min(1), second: z.number().int().min(0) })
            .nullable(),
        }),
      )
      .max(PAGES_FOUND_AT_ONCE),
    /** What to send as "after" for the next pages. Null if these are the last. */
    next: z.number().int().min(1).nullable(),
    /** Whether a program is still going to read some of the pages. */
    isAwaited: z.boolean(),
  }),
});

const words = z.object({
  bg: z.array(z.string()).optional(),
  en: z.array(z.string()).optional(),
  /** In whatever language somebody wrote it. */
  none: z.array(z.string()).optional(),
});
const labelled = z.object({ label: words, value: words });
const measure = z.number().int().min(1);
const picture = z.object({
  ...{ id: z.url(), type: z.literal('Image'), format: z.literal('image/webp') },
  ...{ width: measure, height: measure },
});
const webPage = z.object({
  ...{ id: z.url(), type: z.literal('Text'), format: z.literal('text/html'), label: words },
  language: z.array(z.string()).optional(),
});

/**
 * An item as the programs of libraries and archives read it, version 3.0 of the Presentation API of IIIF:
 * https://iiif.io/api/presentation/3.0/. Pages of other sites may ask for it.
 */
export const openManifest = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/manifest',
  summary: 'Gives the IIIF manifest of a published item, for viewers of other libraries',
  params: pageOfItem().pick({ id: true }),
  type: TYPE_OF_MANIFEST,
  response: z.object({
    '@context': z.string(),
    ...{ id: z.url(), type: z.literal('Manifest'), label: words, summary: words.optional() },
    ...{ metadata: z.array(labelled), requiredStatement: labelled, rights: z.url() },
    provider: z.array(
      z.object({
        ...{ id: z.url(), type: z.literal('Agent'), label: words, homepage: z.array(webPage) },
      }),
    ),
    ...{ homepage: z.array(webPage), thumbnail: z.array(picture) },
    behavior: z.array(z.enum(['paged', 'individuals'])),
    /** One for each page, in the order of the item. */
    items: z
      .array(
        z.object({
          ...{ id: z.url(), type: z.literal('Canvas'), label: words },
          ...{ width: measure, height: measure, thumbnail: z.array(picture) },
          items: z.array(
            z.object({
              ...{ id: z.url(), type: z.literal('AnnotationPage') },
              items: z.array(
                z.object({
                  ...{ id: z.url(), type: z.literal('Annotation') },
                  ...{ motivation: z.literal('painting'), body: picture, target: z.url() },
                }),
              ),
            }),
          ),
        }),
      )
      .max(MOST_IN_MANIFEST),
  }),
});

export type Manifest = z.infer<(typeof openManifest)['response']>;
export type PagesFound = z.infer<(typeof searchPages)['response']>;
export type PageText = z.infer<(typeof readPage)['response']>;
