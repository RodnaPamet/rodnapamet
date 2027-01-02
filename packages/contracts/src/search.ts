import { INTERVIEW_FORMS, LONGEST_SEARCH, SETTLEMENT_KINDS } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { ITEMS_AT_ONCE, line, settlement, year } from './fields.ts';
import { facts } from './told.ts';

/** Nobody turns more pages. With more words they find it sooner. */
const MOST_PAGES = 50;

const named = { name: z.string(), nameLatin: z.string() };

const itemInList = () =>
  z.object({
    id: z.uuid(),
    kind: facts.kind,
    title: z.string(),
    dated: facts.dated,
    date: facts.date,
    settlements: z.array(z.object({ id: z.string(), ...named })),
    /** How large its first picture is. A recording has none. */
    picture: z
      .object({ width: z.number().int().min(1), height: z.number().int().min(1) })
      .nullable(),
    /** How long one hears it. */
    seconds: z.number().int().min(0).nullable(),
    /** Where most of the words stand that somebody has typed, unless that is the title. */
    extract: z
      .object({
        where: z.enum(['about', 'people', 'texts']),
        parts: z.array(z.object({ text: z.string(), isFound: z.boolean() })),
      })
      .nullable(),
  });

/** The end of a word may be missing. Old and new spelling find each other. Each wish makes the answer shorter. */
export const searchArchive = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items',
  summary: 'Finds published items of the archive, and lists the newest if nobody looks for a word',
  query: z.object({
    typed: line(LONGEST_SEARCH).default(''),
    /** Stands in the name of somebody who is on the item or speaks in it. */
    family: line(LONGEST_SEARCH).default(''),
    kind: facts.kind.optional(),
    form: z.enum(INTERVIEW_FORMS).optional(),
    place: settlement().optional(),
    /** The id of a municipality, a region or a land. The last two go by their names in addresses too. */
    area: z
      .string()
      .regex(/^[A-Za-z0-9-]{2,40}$/u)
      .optional(),
    from: z.coerce.number<string>().pipe(year()).optional(),
    to: z.coerce.number<string>().pipe(year()).optional(),
    page: z.coerce.number<string>().int().min(1).max(MOST_PAGES).default(1),
  }),
  response: z.object({
    count: z.number().int().min(0),
    /** There are more than we have counted. */
    isMore: z.boolean(),
    /** The page on which the list goes on, or nothing at its end. */
    next: z.number().int().min(2).max(MOST_PAGES).nullable(),
    items: z.array(itemInList()).max(ITEMS_AT_ONCE),
    /** What the numbers mean by which somebody has chosen. Nothing if there is no such place. */
    place: z.object({ id: z.string(), kind: z.enum(SETTLEMENT_KINDS), ...named }).nullable(),
    area: z
      .object({ id: z.string(), kind: z.enum(['municipality', 'region', 'land']), ...named })
      .nullable(),
  }),
});

/** Another one each time. */
export const meetRecording = defineContract({
  method: 'GET',
  path: '/api/v1/archive/random-recording',
  summary: 'Chooses a published recording by chance',
  response: z.object({ id: z.uuid().nullable() }),
});

const some = {
  count: z.number().int().min(1),
  /** There are more than we have counted. */
  isMore: z.boolean(),
};

/** For looking around without words. What has nothing is left out, and nothing counts that is not public. */
export const totalsOfArchive = defineContract({
  method: 'GET',
  path: '/api/v1/archive/totals',
  summary: 'Counts the published items of each region and land, decade, kind and form of interview',
  response: z.object({
    areas: z.array(
      z.object({
        id: z.string(),
        /** Its name in addresses. */
        slug: z.string(),
        ...some,
      }),
    ),
    /** By their first years. An item that can be from several counts in each. */
    decades: z.array(z.object({ from: z.number().int(), ...some })),
    kinds: z.array(z.object({ kind: facts.kind, ...some })),
    forms: z.array(z.object({ form: z.enum(INTERVIEW_FORMS), ...some })),
  }),
});

/** As it stands in the address. */
export type ArchiveSearch = z.input<typeof searchArchive.query>;
export type ArchiveFound = z.infer<typeof searchArchive.response>;
export type FoundInArchive = ArchiveFound['items'][number];
export type MetRecording = z.infer<typeof meetRecording.response>;
export type ArchiveTotals = z.infer<typeof totalsOfArchive.response>;
