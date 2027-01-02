import {
  CALENDARS,
  FILES_OF,
  INTERVIEW_FORMS,
  ITEM_KINDS,
  MENTION_ROLES,
  MOST_CHAPTERS,
  MOST_FILES,
  MOST_MENTIONS,
  MOST_PRIVATE_LINKS,
  MOST_SETTLEMENTS,
  MOST_SPEAKERS,
  PICTURE_NAMES,
  RIGHTS,
  STORY_KINDS,
  WAVE_POINTS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, wayToFile } from './contract.ts';
import { pageOfItem } from './fields.ts';
import { aboutPerson } from './person.ts';
import { place, position } from './told.ts';

/*
 * A contributor can show an item that is not public yet to other members, each by a link of their own.
 */

const oneItem = z.object({ id: z.uuid() });

/** What the address of a link ends with. It stands behind the # there, which browsers send nowhere. */
const token = () => z.string().regex(/^[\w-]{43}$/u);

export const shareItem = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/links',
  summary: 'Makes a link by which one other member can look at an item that is not public yet',
  params: oneItem,
  response: z.object({
    id: z.uuid(),
    /** Only this answer has it. Whoever loses it makes another link. */
    token: token(),
    /** Until then somebody can open it. For whoever has opened it, it works until it is taken back. */
    endsAt: z.iso.datetime(),
  }),
  status: 201,
});

export const listLinks = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/links',
  summary: 'The links to an item of the member, the last one first',
  params: oneItem,
  response: z.object({
    links: z
      .array(
        z.object({
          ...{ id: z.uuid(), madeAt: z.iso.datetime(), endsAt: z.iso.datetime() },
          openedAt: z.iso.datetime().nullable(),
          /** What whoever has opened it is called here, if they have said so. They have agreed to this. */
          openedBy: z.string().nullable(),
        }),
      )
      .max(MOST_PRIVATE_LINKS)
      .readonly(),
  }),
});

export const withdrawLink = defineContract({
  method: 'DELETE',
  path: '/api/v1/archive/items/{id}/links/{link}',
  summary: 'Takes a link back. Nobody gets to the item by it any more',
  params: z.object({ id: z.uuid(), link: z.uuid() }),
  response: z.object({}),
});

export const openLink = defineContract({
  method: 'POST',
  path: '/api/v1/shared-items',
  summary: 'Opens a link for the member, whom its contributor then sees by name',
  body: z.object({ token: token() }),
  /** With this number they come back, and nobody else. */
  response: oneItem,
});

const measure = z.int().min(1);
const second = z.int().min(0);

const common = {
  title: z.string(),
  description: z.string().nullable(),
  dated: z.string().nullable(),
  date: z.object({ edtf: z.string(), calendar: z.enum(CALENDARS).nullable() }).nullable(),
  institution: z.string().nullable(),
  source: z.string().nullable(),
  rights: z.enum(RIGHTS),
  language: z.string().nullable(),
  mentions: z
    .array(
      aboutPerson(
        z.object({
          ...{ id: z.uuid(), role: z.enum(MENTION_ROLES), name: z.string() },
          ...{ bornIn: z.int().optional(), diedIn: z.int().optional() },
          position: position.optional(),
        }),
      ),
    )
    .max(MOST_MENTIONS)
    .readonly(),
};

const pictured = z.object({
  kind: z.enum(ITEM_KINDS).exclude(['audio']),
  ...common,
  pictures: z
    .array(z.object({ first: measure, pages: measure, width: measure, height: measure }))
    .max(MOST_FILES)
    .readonly(),
});

const recorded = z.object({
  kind: z.literal('audio'),
  ...common,
  form: z.enum(INTERVIEW_FORMS).nullable(),
  story: z.enum(STORY_KINDS).nullable(),
  speakers: z
    .array(
      aboutPerson(
        z.object({
          ...{ id: z.uuid(), name: z.string().optional(), initials: z.string().optional() },
          ...{ bornIn: z.int().optional(), diedIn: z.int().optional(), age: z.int().optional() },
          ...{ settlement: z.string().optional(), region: z.string().optional() },
        }),
      ),
    )
    .max(MOST_SPEAKERS)
    .readonly(),
  sounds: z
    .array(
      z.object({
        seconds: measure,
        wave: z.array(z.int().min(0).max(255)).max(WAVE_POINTS),
      }),
    )
    .max(FILES_OF.audio.most)
    .readonly(),
  chapters: z
    .array(
      z.object({
        ...{ part: measure, second },
        ...{ question: measure.nullable(), title: z.string().nullable() },
      }),
    )
    .max(MOST_CHAPTERS)
    .readonly(),
  /** Whether there is silence in it on purpose. */
  isMuted: z.boolean(),
});

/** What is written on its pages, or said in it, is not here. Everybody reads it once the item is public. */
export const lookThrough = defineContract({
  method: 'GET',
  path: '/api/v1/shared-items/{link}',
  summary: 'Shows an item to a member who has opened a link to it, as everybody would see it',
  params: z.object({ link: z.uuid() }),
  response: z.discriminatedUnion('isPublic', [
    /** Everybody can see it by now, on its own page. */
    z.object({ isPublic: z.literal(true), id: z.uuid() }),
    z.object({
      isPublic: z.literal(false),
      item: z.discriminatedUnion('kind', [pictured, recorded]),
      /** What it is about, with what people call it. */
      places: z.array(place).max(MOST_SETTLEMENTS).readonly(),
      /** Where those are from who speak in it. */
      homes: z.array(place).max(MOST_SPEAKERS).readonly(),
    }),
  ]),
});

const pageOfLink = () => pageOfItem().omit({ id: true }).extend({ link: z.uuid() });

export const showSharedPage = defineContract({
  method: 'GET',
  path: '/api/v1/shared-items/{link}/pages/{number}/views/{name}',
  summary: 'Leads to the picture of a page for a member who has opened a link to the item',
  params: pageOfLink().extend({ name: z.enum(PICTURE_NAMES) }),
  response: wayToFile,
  status: 307,
});

export const playSharedPart = defineContract({
  method: 'GET',
  path: '/api/v1/shared-items/{link}/parts/{number}/sound',
  summary: 'Leads to the sound of a part for a member who has opened a link to the recording',
  params: pageOfLink(),
  response: wayToFile,
  status: 307,
});

/** The answer is the same whoever asks, and also if there is no such item. */
export const visitItem = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/visits',
  summary:
    'Tells that somebody has looked at an item for a while. Only how many there were is kept',
  params: oneItem,
  response: z.object({}),
});

export type LinksPage = z.output<(typeof listLinks)['response']>;
export type SharedItemPage = z.output<(typeof lookThrough)['response']>;
