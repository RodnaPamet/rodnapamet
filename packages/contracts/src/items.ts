import {
  FILES_OF,
  CALENDARS,
  CONSENT_WAYS,
  DECLARED,
  FILE_FAULTS,
  FILE_STATES,
  GIVERS_AT_ONCE,
  HIDDEN_RADIUS,
  INTERVIEW_FORMS,
  ITEM_KINDS,
  ITEM_STATES,
  KEPT_NAMES,
  LONGEST_DATE,
  LONGEST_DESCRIPTION,
  LONGEST_HOLDER,
  LONGEST_NOTE,
  MENTION_ROLES,
  MENTIONED_NAME,
  MOST_CONSENTS,
  MOST_FILES,
  MOST_HIDDEN,
  MOST_MENTIONS,
  MOST_SETTLEMENTS,
  MOST_SPEAKERS,
  ORIGINAL_HOLDERS,
  POSITIONS,
  RELATIONS,
  RIGHTS,
  SHOWN_AS,
  STORY_KINDS,
  TITLE_LENGTH,
  WAVE_POINTS,
  WORTHS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  chapters,
  heardAt,
  ITEMS_AT_ONCE,
  line,
  lines,
  mutedMoments,
  settlement,
  year,
} from './fields.ts';
import { aboutPerson } from './person.ts';

/** Everything of an item may be missing while it is a draft. */
const facts = {
  kind: z.enum(ITEM_KINDS),
  title: line(TITLE_LENGTH.max).min(1).nullable(),
  description: lines(LONGEST_DESCRIPTION).min(1).nullable(),
  /** When it is from, in the words of the family. "date" is what we have understood of it. */
  dated: line(LONGEST_DATE).min(1).nullable(),
  date: z.object({ edtf: z.string().max(30), calendar: z.enum(CALENDARS).nullable() }).nullable(),
  settlements: z.array(settlement()).max(MOST_SETTLEMENTS).readonly(),
  holder: z.enum(ORIGINAL_HOLDERS).nullable(),
  institution: line(LONGEST_HOLDER).min(1).nullable(),
  source: line(LONGEST_NOTE).min(1).nullable(),
  rights: z.enum(RIGHTS).nullable(),
  rightsNote: lines(LONGEST_NOTE).min(1).nullable(),
  /** ISO 639, as in "bg" or "cu". */
  language: z
    .string()
    .regex(/^[a-z]{2,3}$/u)
    .nullable(),
  showsLiving: z.boolean().nullable(),
};

/** Where somebody is in a picture, in thousandths of its width and height, or when they speak. */
const position = z.union([
  z.object({
    x: z.number().min(0).max(POSITIONS),
    y: z.number().min(0).max(POSITIONS),
  }),
  z.object({ second: z.int().min(0) }),
]);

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

const mention = aboutPerson(
  z.object({
    id: z.uuid(),
    role: z.enum(MENTION_ROLES),
    name: z.string(),
    declared: z.enum(DECLARED).optional(),
    bornIn: z.int().optional(),
    diedIn: z.int().optional(),
    position: position.optional(),
  }),
);

/** A settlement with what people call it. */
const place = z.object({
  ...{ id: z.string(), name: z.string(), kind: z.string() },
  municipality: z.string().nullable(),
});

const speaker = aboutPerson(
  z.object({
    id: z.uuid(),
    name: z.string().optional(),
    declared: z.enum(DECLARED).optional(),
    bornIn: z.int().optional(),
    diedIn: z.int().optional(),
    age: z.int().optional(),
    relation: z.enum(RELATIONS).optional(),
    settlement: z.string().optional(),
    shownAs: z.enum(SHOWN_AS).optional(),
  }),
);

/** Round places in a picture, in thousandths of its width, its height and its longer side. */
const hiddenPlaces = z
  .array(
    z.object({
      x: z.int().min(0).max(POSITIONS),
      y: z.int().min(0).max(POSITIONS),
      radius: z.int().min(HIDDEN_RADIUS.min).max(HIDDEN_RADIUS.max),
    }),
  )
  .max(MOST_HIDDEN)
  .readonly();

const file = z.object({
  id: z.uuid(),
  type: z.string(),
  size: z.int(),
  state: z.enum(FILE_STATES),
  /** Why we could not take it. */
  fault: z.enum(FILE_FAULTS).optional(),
  /** Under which names showFile leads to it. */
  views: z.array(z.enum(KEPT_NAMES)).max(KEPT_NAMES.length).readonly(),
  /** How many it has, if it is a book or another document. Whatever has no pages has no number here. */
  pages: z.int().optional(),
  /** How long it is, if it is a recording that we have already looked at. */
  seconds: z.int().optional(),
  /** How loud it is from its beginning to its end, for a picture of it. */
  wave: z.array(z.int().min(0).max(255)).max(WAVE_POINTS).optional(),
  /** What nobody but the contributor shall see in it. */
  hidden: hiddenPlaces,
  /** What nobody but the contributor shall hear in it. */
  muted: mutedMoments(),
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
  query: z.object({ after: z.uuid().optional() }),
  response: z.object({
    items: z
      .array(
        z.object({
          ...{ id: z.uuid(), kind: facts.kind, title: z.string().nullable(), state },
          changedAt: z.iso.datetime(),
          /** The file that stands for the item. */
          first: file.nullable(),
        }),
      )
      .max(ITEMS_AT_ONCE)
      .readonly(),
    next: z.uuid().nullable(),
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
    facts: z.object({
      ...facts,
      title: z.string().nullable(),
      description: z.string().nullable(),
      dated: z.string().nullable(),
      institution: z.string().nullable(),
      source: z.string().nullable(),
      rightsNote: z.string().nullable(),
    }),
    /** The settlements of the facts, with what people call them. */
    places: z.array(place).max(MOST_SETTLEMENTS).readonly(),
    /** The people who are told of, except those who speak in a recording. They are in its interview. */
    mentions: z.array(mention).max(MOST_MENTIONS).readonly(),
    files: z.array(file).max(MOST_FILES).readonly(),
    /** Who has agreed to be seen in the photograph, the first one first. Their names are not here. */
    consents: z
      .array(
        z.object({
          ...{ id: z.uuid(), way: z.enum(CONSENT_WAYS), givenAt: z.iso.datetime() },
          /** Only one that stands counts. If it is overtaken, everybody has to be asked again. */
          worth: z.enum(WORTHS),
        }),
      )
      .max(MOST_CONSENTS)
      .readonly(),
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
    /** What is told of a recording. Nothing else has an interview. */
    interview: z
      .object({
        form: z.enum(INTERVIEW_FORMS).nullable(),
        story: z.enum(STORY_KINDS).nullable(),
        chapters: chapters(),
        speakers: z
          .array(
            z.object({
              who: speaker,
              consent: z
                .object({
                  ...{ way: z.enum(CONSENT_WAYS), givenAt: z.iso.datetime() },
                  /** Only one that stands counts. */
                  worth: z.enum(WORTHS),
                  /** Everybody may also read their name and where they are from. */
                  isNamed: z.boolean(),
                  heard: heardAt().nullable(),
                })
                .nullable(),
            }),
          )
          .max(MOST_SPEAKERS)
          .readonly(),
        /** The settlements that the speakers are from, with what people call them. */
        homes: z.array(place).max(MOST_SPEAKERS).readonly(),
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
export type OwnItemsPage = z.output<(typeof listOwnItems)['response']>;
export type DraftWish = z.input<(typeof keepDraft)['body']>;
