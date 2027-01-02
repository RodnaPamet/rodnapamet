import {
  COVER_REASONS,
  CALENDARS,
  CONSENT_WAYS,
  DECLARED,
  FILE_FAULTS,
  FILE_STATES,
  HIDDEN_RADIUS,
  INTERVIEW_FORMS,
  ITEM_KINDS,
  ITEM_OUTCOMES,
  KEPT_NAMES,
  LONGEST_DATE,
  LONGEST_DESCRIPTION,
  LONGEST_HOLDER,
  LONGEST_NOTE,
  MENTION_ROLES,
  MOST_CONSENTS,
  MOST_FILES,
  MOST_HIDDEN,
  MOST_MENTIONS,
  MOST_SETTLEMENTS,
  MOST_SPEAKERS,
  ORIGINAL_HOLDERS,
  POSITIONS,
  RELATIONS,
  RETURN_REASONS,
  RIGHTS,
  SHOWN_AS,
  STORY_KINDS,
  SUSPENSION_CAUSES,
  SUSPENSION_GROUNDS,
  TITLE_LENGTH,
  WAVE_POINTS,
  WORTHS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { chapters, heardAt, line, lines, mutedMoments, settlement } from './fields.ts';
import { aboutPerson } from './person.ts';

/*
 * What a contributor has told of an item. They read it again themselves, and so does whoever reviews it.
 */

/** Everything of an item may be missing while it is a draft. */
export const facts = {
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
export const position = z.union([
  z.object({
    x: z.number().min(0).max(POSITIONS),
    y: z.number().min(0).max(POSITIONS),
  }),
  z.object({ second: z.int().min(0) }),
]);

const mention = aboutPerson(
  z.object({
    id: z.uuid(),
    role: z.enum(MENTION_ROLES),
    name: z.string(),
    declared: z.enum(DECLARED).optional(),
    /** They are said to have died, and nobody but the contributor has said so. */
    isDoubtful: z.boolean().optional(),
    bornIn: z.int().optional(),
    diedIn: z.int().optional(),
    position: position.optional(),
  }),
);

/** A settlement with what people call it. */
export const place = z.object({
  ...{ id: z.string(), name: z.string(), kind: z.string() },
  municipality: z.string().nullable(),
});

const speaker = aboutPerson(
  z.object({
    id: z.uuid(),
    name: z.string().optional(),
    declared: z.enum(DECLARED).optional(),
    isDoubtful: z.boolean().optional(),
    bornIn: z.int().optional(),
    diedIn: z.int().optional(),
    age: z.int().optional(),
    relation: z.enum(RELATIONS).optional(),
    settlement: z.string().optional(),
    shownAs: z.enum(SHOWN_AS).optional(),
  }),
);

/** Round places in a picture, in thousandths of its width, its height and its longer side. */
export const hiddenPlaces = z
  .array(
    z.object({
      x: z.int().min(0).max(POSITIONS),
      y: z.int().min(0).max(POSITIONS),
      radius: z.int().min(HIDDEN_RADIUS.min).max(HIDDEN_RADIUS.max),
    }),
  )
  .max(MOST_HIDDEN)
  .readonly();

export const file = z.object({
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

/** What both of them read. */
export const told = {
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
};

/** What we have decided about an item. */
export const decided = z.object({
  decidedAt: z.iso.datetime(),
  outcome: z.enum(ITEM_OUTCOMES),
  /** Why it went back to its contributor. */
  reasons: z.array(z.enum(RETURN_REASONS)).max(RETURN_REASONS.length).readonly(),
  words: z.string().nullable(),
});

/** When one of us has last covered a part of it for its contributor, and why, since the beginning. */
export const covered = z
  .object({
    at: z.iso.datetime(),
    reasons: z.array(z.enum(COVER_REASONS)).min(1).max(COVER_REASONS.length).readonly(),
  })
  .nullable();

/** Why we have taken an item down. Its contributor reads all of it. */
export const takenDown = {
  ...{ takenDownAt: z.iso.datetime(), explanation: z.string() },
  ground: z.enum(SUSPENSION_GROUNDS),
  cause: z.enum(SUSPENSION_CAUSES),
};

/** What is told of a recording. Nothing else has an interview. */
export const interview = z.object({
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
});
