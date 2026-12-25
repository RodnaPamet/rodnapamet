import {
  APPLICATION_STATES,
  SETTLEMENT_KINDS,
  SHOWN_NAME_LENGTH,
  STEWARD_WHY_LENGTH,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { APPLICATIONS_AT_ONCE, line, lines, reason } from './fields.ts';

const settlement = () => z.string().regex(/^[1-9]\d{0,8}$/u);
const params = z.object({ id: z.uuid() });
const nothing = z.object({});

const place = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(SETTLEMENT_KINDS),
  /** Many places have the same name. */
  municipality: z.string().nullable(),
});

/** The name that the page of the place shows to everybody. Null for whoever wants none there. */
const shownAs = z.string().nullable();

/** A conflict means that they look after this place already, or have asked for it. */
export const applyForStewardship = defineContract({
  method: 'POST',
  path: '/api/v1/settlements/{settlement}/steward-applications',
  summary: 'Asks our team to become a steward of a town or village',
  params: z.object({ settlement: settlement() }),
  body: z.object({
    why: lines(STEWARD_WHY_LENGTH.max).min(STEWARD_WHY_LENGTH.min),
    shownAs: line(SHOWN_NAME_LENGTH.max).min(SHOWN_NAME_LENGTH.min).nullable(),
  }),
  response: nothing,
});

export const listOwnStewardships = defineContract({
  method: 'GET',
  path: '/api/v1/account/stewardships',
  summary: 'Lists the places that this member looks after, and what became of what they asked for',
  response: z.object({
    /** Whether they may ask for a place: they need a profile and have to be grown up. */
    mayApply: z.boolean(),
    stewardships: z.array(z.object({ id: z.uuid(), place, since: z.iso.datetime(), shownAs })),
    /** The latest first. */
    applications: z
      .array(
        z.object({
          id: z.uuid(),
          place,
          sentAt: z.iso.datetime(),
          state: z.enum(APPLICATION_STATES),
          decidedAt: z.iso.datetime().nullable(),
          /** Why it was declined. */
          reason: z.string().nullable(),
        }),
      )
      .max(APPLICATIONS_AT_ONCE),
  }),
});

export const hideStewardName = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/stewardships/{id}/name',
  summary: 'Takes the name of a steward off the page of the place that they look after',
  params,
  response: nothing,
});

export const stepDown = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/stewardships/{id}',
  summary: 'Ends being the steward of a place, for the steward themselves',
  params,
  response: nothing,
});

const after = z.uuid().optional();

export const listStewardApplications = defineContract({
  method: 'GET',
  path: '/api/v1/staff/steward-applications',
  summary: 'Lists for our team who wants to become a steward, the oldest first',
  query: z.object({ after }),
  response: z.object({
    applications: z
      .array(
        z.object({
          id: z.uuid(),
          place,
          member: z.uuid(),
          /** Nobody decides about what they asked for themselves. */
          isYours: z.boolean(),
          why: z.string(),
          shownAs,
          sentAt: z.iso.datetime(),
          /** How many look after this place now. */
          stewards: z.number().int(),
        }),
      )
      .max(APPLICATIONS_AT_ONCE),
    /** The last of these, where more follow. Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** A conflict means that somebody else was faster. */
export const decideStewardApplication = defineContract({
  method: 'POST',
  path: '/api/v1/staff/steward-applications/{id}/decision',
  summary: 'Makes a member the steward of the place that they asked for, or declines',
  params,
  body: z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('accept') }),
    /** The member reads why. */
    z.object({ decision: z.literal('decline'), reason: reason() }),
  ]),
  response: nothing,
});

export const dismissSteward = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/members/{id}/stewardships/{settlement}',
  summary: 'Takes a town or village from its steward, who hears of it',
  params: z.object({ id: z.uuid(), settlement: settlement() }),
  response: nothing,
});

export type StewardWish = z.output<typeof applyForStewardship.body>;
export type OwnStewardships = z.output<typeof listOwnStewardships.response>;
export type ApplicationsWish = z.output<typeof listStewardApplications.query>;
export type StewardApplications = z.output<typeof listStewardApplications.response>;
export type ApplicationDecision = z.output<typeof decideStewardApplication.body>;
