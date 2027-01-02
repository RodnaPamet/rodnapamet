import {
  EXPLANATION_LENGTH,
  MOST_PASSKEYS,
  OPENING_PURPOSES,
  ROLES,
  SPACE,
  SPACE_DAYS,
  SUSPENSION_CAUSES,
  SUSPENSION_DAYS,
  SUSPENSION_GROUNDS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  ACTS_AT_ONCE,
  emailAddress,
  language,
  leavesAt,
  lines,
  mobileNumber,
  provider,
  reason,
  suspension,
} from './fields.ts';

const params = z.object({ id: z.uuid() });

/** For somebody's files. What they have brought counts in bytes, and what they may bring in gigabytes. */
const space = z.object({
  used: z.int().min(0),
  gigabytes: z.int().min(1),
  /** When it is again as much as everybody has. Null if it stays like that. */
  until: z.iso.datetime().nullable(),
});

const roles = () =>
  z
    .array(
      z.object({
        role: z.enum(ROLES),
        /** Of a steward: the only place where the role counts. */
        settlement: z.string().nullable(),
        settlementName: z.string().nullable(),
        since: z.iso.datetime(),
      }),
    )
    .max(100);

/**
 * Finds an account by something that its member has told us. There is no search by name, because whoever
 * looks around could use it. The answer holds nothing that says who the person is.
 */
export const findMember = defineContract({
  method: 'POST',
  path: '/api/v1/staff/member-searches',
  summary: 'Finds an account by its exact address, telephone or number, for our team',
  body: z.discriminatedUnion('by', [
    z.object({ by: z.literal('email'), email: emailAddress() }),
    z.object({ by: z.literal('phone'), phone: mobileNumber() }),
    z.object({ by: z.literal('id'), id: z.uuid() }),
  ]),
  response: z.object({
    member: z
      .object({
        id: z.uuid(),
        since: z.iso.datetime(),
        roles: roles(),
        leavesAt: leavesAt(),
        isSuspended: z.boolean(),
        /** Nobody of our team works on their own account. */
        isYou: z.boolean(),
        space,
      })
      .nullable(),
  }),
});

/** Opens what we have about the member of an account. Who opened it, when and why stays written down. */
export const openMember = defineContract({
  method: 'POST',
  path: '/api/v1/staff/members/{id}/openings',
  summary: 'Shows our team the data of an account, after a reason that stays written down',
  params,
  body: z.object({ purpose: z.enum(OPENING_PURPOSES), reason: reason() }),
  response: z.object({
    id: z.uuid(),
    since: z.iso.datetime(),
    language: language(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    /** Null until they have filled in their profile. */
    name: z.string().nullable(),
    age: z.enum(['unknown', 'young', 'grown']),
    entrance: z.object({
      hasPassword: z.boolean(),
      /** Since when they also need the app for the second step. */
      appSince: z.iso.datetime().nullable(),
      recoveryCodesLeft: z.int().min(0),
      passkeys: z.int().min(0).max(MOST_PASSKEYS),
      providers: z.array(provider()).max(2),
    }),
    /** Null if no device of theirs is signed in. */
    lastUsedAt: z.iso.datetime().nullable(),
    roles: roles(),
    leavesAt: leavesAt(),
    /** Whether it goes because somebody has shown us that its member has died. */
    isDeathReported: z.boolean(),
    suspension: suspension(),
    /** With what the member wants to sign in from now on, while our team gives them the account back. */
    recovery: z
      .object({ id: z.uuid(), email: z.string().nullable(), phone: z.string().nullable() })
      .nullable(),
  }),
});

/**
 * Corrects an age that a member has typed wrong, after they have told us. The date of birth is not kept, as
 * when they told us themselves.
 */
export const correctAge = defineContract({
  method: 'POST',
  path: '/api/v1/staff/members/{id}/age-corrections',
  summary: 'Corrects the age of a member, after a reason that stays written down, for our team',
  params,
  body: z.object({ bornOn: z.iso.date(), reason: reason() }),
  response: z.object({}),
});

/**
 * Says how much space a member has for files from now on, instead of what was said before. With as much as
 * everybody has, nothing more is left of it. What they have brought stays in any case.
 */
export const giveSpace = defineContract({
  method: 'POST',
  path: '/api/v1/staff/members/{id}/space-changes',
  summary: 'Says how much space a member has for files, after a reason that stays written down',
  params,
  body: z.object({
    gigabytes: z.int().min(SPACE.min).max(SPACE.max),
    /** Null: for good. */
    days: z.int().min(SPACE_DAYS.min).max(SPACE_DAYS.max).nullable(),
    reason: reason(),
  }),
  response: z.object({ space }),
});

/** Closes an account for some time. Its member gets everything that stands here as our reasons. */
export const suspendMember = defineContract({
  method: 'POST',
  path: '/api/v1/staff/members/{id}/suspension',
  summary: 'Suspends an account and tells its member why, for our team',
  params,
  body: z.object({
    ground: z.enum(SUSPENSION_GROUNDS),
    cause: z.enum(SUSPENSION_CAUSES),
    /** What happened, and which law or rule it breaks. The member reads it. */
    explanation: lines(EXPLANATION_LENGTH.max).min(EXPLANATION_LENGTH.min),
    /** Null: until our team ends it. */
    days: z.int().min(SUSPENSION_DAYS.min).max(SUSPENSION_DAYS.max).nullable(),
  }),
  response: z.object({}),
});

export const liftSuspension = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/members/{id}/suspension',
  summary: 'Opens a suspended account before its time, for our team',
  params,
  response: z.object({}),
});

/** Every role but that of a steward, who also needs a settlement. */
const roleOfMember = z.object({ id: z.uuid(), role: z.enum(ROLES).exclude(['steward']) });

export const giveRole = defineContract({
  method: 'PUT',
  path: '/api/v1/staff/members/{id}/roles/{role}',
  summary: 'Gives a role to a member, who hears of it',
  params: roleOfMember,
  response: z.object({}),
});

export const takeRole = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/members/{id}/roles/{role}',
  summary: 'Takes a role from a member, who hears of it',
  params: roleOfMember,
  response: z.object({}),
});

/** What people did, and what happened to accounts, the latest first. */
export const listActs = defineContract({
  method: 'GET',
  path: '/api/v1/staff/acts',
  summary: 'Shows our team who did what, and why',
  query: z.object({
    /** Only what was done to this account. */
    to: z.uuid().optional(),
    /** Only what this member did. */
    by: z.uuid().optional(),
    /** From the answer before: goes on from there. */
    after: z.uuid().optional(),
  }),
  response: z.object({
    acts: z
      .array(
        z.object({
          id: z.uuid(),
          at: z.iso.datetime(),
          action: z.string(),
          /** Null if the site noted it by itself. The name is there only for those of our team. */
          by: z.object({ id: z.uuid(), name: z.string().nullable() }).nullable(),
          to: z.uuid().nullable(),
          /** The request about personal data for which it was done. */
          request: z.object({ id: z.uuid(), number: z.string() }).nullable(),
          /** The town or village whose page it was about. */
          settlement: z.object({ id: z.string(), name: z.string() }).nullable(),
          /** The item in the archive to which it was done. Its title is null once it is gone. */
          item: z.object({ id: z.uuid(), title: z.string().nullable() }).nullable(),
          purpose: z.enum(OPENING_PURPOSES).nullable(),
          reason: z.string().nullable(),
        }),
      )
      .max(ACTS_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

export type MemberWish = z.output<typeof findMember.body>;
export type FoundMember = NonNullable<z.output<typeof findMember.response>['member']>;
export type Opening = z.output<typeof openMember.body>;
export type OpenedMember = z.output<typeof openMember.response>;
export type AgeCorrection = z.output<typeof correctAge.body>;
export type SpaceGiven = z.output<typeof giveSpace.body>;
export type SuspensionWish = z.output<typeof suspendMember.body>;
export type ActsWish = z.output<typeof listActs.query>;
export type Acts = z.output<typeof listActs.response>;
