import {
  CORRECTION_STATES,
  FACT_SOURCE_LENGTH,
  HISTORY_LENGTH,
  MOST_OTHER_NAMES,
  NAME_LANGUAGES,
  OTHER_NAME_KINDS,
  PLACE_NAME_SOURCES,
  SETTLEMENT_KINDS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { CORRECTIONS_AT_ONCE, line, lines, reason, VERSIONS_AT_ONCE } from './fields.ts';

/** A number in an address, where everything is text. */
const numberInAddress = () => z.string().regex(/^[1-9]\d{0,8}$/u);
const settlement = numberInAddress;
const params = z.object({ settlement: settlement() });
const version = () => z.number().int().min(1);
const nothing = z.object({});

const point = () => z.object({ latitude: z.number(), longitude: z.number() });

/** From where somebody knows what they write. */
const factSource = () => line(FACT_SOURCE_LENGTH.max).min(FACT_SOURCE_LENGTH.min);

const writtenName = z.object({
  language: z.enum(NAME_LANGUAGES),
  name: line(100).min(1),
  kind: z.enum(OTHER_NAME_KINDS),
  since: z.number().int().nullable(),
  until: z.number().int().nullable(),
});

/** The whole page as somebody wants it. What has changed on it the site finds by itself. */
const writtenFacts = z.object({
  ours: line(100).nullable(),
  point: point().nullable(),
  names: z.array(writtenName).max(MOST_OTHER_NAMES),
  history: z
    .object({
      text: lines(HISTORY_LENGTH.max).min(HISTORY_LENGTH.min),
      source: factSource(),
    })
    .nullable(),
});

const name = z.object({
  language: z.enum(NAME_LANGUAGES),
  name: z.string(),
  kind: z.enum(OTHER_NAME_KINDS),
  since: z.number().int().nullable(),
  until: z.number().int().nullable(),
  source: z.enum(PLACE_NAME_SOURCES),
});
const history = z.object({ text: z.string(), source: z.string() });

const facts = z.object({
  /** What Bulgarians call a place abroad. Null at home, where the state says it. */
  ours: z.string().nullable(),
  /** Null if nobody knows where it was. */
  point: point().nullable(),
  /** All but those that a state gives it today. */
  names: z.array(name),
  history: history.nullable(),
});

const change = <Part extends z.ZodType>(part: Part) =>
  z.object({ before: part.nullable(), after: part.nullable() });

/** Only what differs. Of the names one by one, and null where there is nothing. */
const changes = z.object({
  ours: change(z.string()).optional(),
  point: change(point()).optional(),
  names: z.array(change(name)).optional(),
  history: change(history).optional(),
});

/** Which place something is about. */
const place = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(SETTLEMENT_KINDS),
  /** Many places have the same name. */
  municipality: z.string().nullable(),
});

/** What stands on the page of a settlement, for whoever wants to correct it. */
export const openPlacePage = defineContract({
  method: 'GET',
  path: '/api/v1/settlements/{settlement}/content',
  summary: 'What members can correct on the page of a town or village, as it is now',
  params,
  response: z.object({
    place,
    /** The language in which its state writes. Null in Bulgaria. */
    language: z.enum(NAME_LANGUAGES).nullable(),
    /** Grows with every change. */
    version: version(),
    facts,
    /** Whether whoever asks may accept corrections here and bring older versions back. */
    canDecide: z.boolean(),
  }),
});

/** A conflict means that the page has changed since it was opened. */
export const suggestCorrection = defineContract({
  method: 'POST',
  path: '/api/v1/settlements/{settlement}/corrections',
  summary: 'Suggests how the page of a town or village should be',
  params,
  body: z.object({
    /** The version that was on the screen. */
    version: version(),
    facts: writtenFacts,
    source: factSource(),
  }),
  response: nothing,
});

const correction = z.object({
  id: z.uuid(),
  place,
  sentAt: z.iso.datetime(),
  changes,
  /** From where whoever wrote it knows it. */
  source: z.string(),
});
/** From the answer before: goes on from there. */
const after = z.uuid().optional();
/** Null at the end. */
const next = z.uuid().nullable();

export const listOwnCorrections = defineContract({
  method: 'GET',
  path: '/api/v1/account/corrections',
  summary: 'Lists the corrections that this member has suggested, with what became of them',
  query: z.object({ settlement: settlement().optional(), after }),
  response: z.object({
    corrections: z
      .array(
        correction.extend({
          state: z.enum(CORRECTION_STATES),
          decidedAt: z.iso.datetime().nullable(),
          /** Why it was declined. */
          reason: z.string().nullable(),
        }),
      )
      .max(CORRECTIONS_AT_ONCE),
    next,
  }),
});

/** Those for which whoever asks may decide: all, or those of the settlements that they look after. */
export const listCorrections = defineContract({
  method: 'GET',
  path: '/api/v1/corrections',
  summary: 'Lists the corrections that wait for a decision, for those who may decide',
  query: z.object({ settlement: settlement().optional(), after }),
  response: z.object({
    corrections: z
      .array(
        correction.extend({
          /** Whether the page still is as it was, where this changes it. If not, it can only be declined. */
          fits: z.boolean(),
          isYours: z.boolean(),
          /** Who wrote it. Only for our team: whoever looks after a village knows the people there. */
          member: z.uuid().nullable(),
        }),
      )
      .max(CORRECTIONS_AT_ONCE),
    next,
  }),
});

/** A conflict means that somebody else was faster, or that the page has changed. */
export const decideCorrection = defineContract({
  method: 'POST',
  path: '/api/v1/corrections/{id}/decision',
  summary: 'Puts a correction on the page, or declines it, for those who may decide',
  params: z.object({ id: z.uuid() }),
  body: z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('accept') }),
    /** The member reads why. */
    z.object({ decision: z.literal('decline'), reason: reason() }),
  ]),
  response: nothing,
});

export const listVersions = defineContract({
  method: 'GET',
  path: '/api/v1/settlements/{settlement}/versions',
  summary: 'Lists the versions of the page of a town or village, the latest first',
  params,
  query: z.object({
    /** From the answer before: goes on with what is older. */
    before: numberInAddress().optional(),
  }),
  response: z.object({
    /** None if nobody has corrected the page yet. */
    versions: z
      .array(
        z.object({
          number: version(),
          madeAt: z.iso.datetime(),
          facts,
          /** The correction that made it, or the older version that was brought back. */
          source: z.string().nullable(),
          restored: version().nullable(),
        }),
      )
      .max(VERSIONS_AT_ONCE),
    /** Null at the end. */
    next: version().nullable(),
  }),
});

/** A conflict means that the page has changed since, or already says the same. */
export const restoreVersion = defineContract({
  method: 'POST',
  path: '/api/v1/settlements/{settlement}/restorations',
  summary: 'Brings an older version of the page of a town or village back',
  params,
  body: z.object({
    number: version(),
    /** The version that was on the screen. */
    version: version(),
  }),
  response: nothing,
});

export type PlaceOfPage = z.output<typeof place>;
export type OpenedPlacePage = z.output<typeof openPlacePage.response>;
export type CorrectionWish = z.output<typeof suggestCorrection.body>;
export type CorrectionsWish = z.output<typeof listCorrections.query>;
export type OwnCorrections = z.output<typeof listOwnCorrections.response>;
export type WaitingCorrections = z.output<typeof listCorrections.response>;
export type CorrectionDecision = z.output<typeof decideCorrection.body>;
export type VersionsWish = z.output<typeof listVersions.query>;
export type PlaceVersions = z.output<typeof listVersions.response>;
export type RestorationWish = z.output<typeof restoreVersion.body>;
