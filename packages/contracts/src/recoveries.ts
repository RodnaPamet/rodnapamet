import { RECOVERY_CHECKS, RECOVERY_STATES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { emailAddress, mobileNumber, RECOVERIES_AT_ONCE } from './fields.ts';

const params = z.object({ id: z.uuid() });
const nothing = z.object({});

/** What one of our team did for a recovery, and when. */
const step = z.object({
  at: z.iso.datetime(),
  /** The name is null when they have left our team. */
  by: z.object({ id: z.uuid(), name: z.string().nullable() }),
});
/** The same, with how they made sure whose account it is. */
const checked = step.extend({ check: z.enum(RECOVERY_CHECKS) });

/**
 * Everybody who may do this sees all of it, because two who deceive together can be found out only by the
 * others. To what address or telephone an account shall go stands with the account itself, which nobody
 * opens without a reason.
 */
export const listRecoveries = defineContract({
  method: 'GET',
  path: '/api/v1/staff/recoveries',
  summary: 'Lists the lost accounts that our team gives back, for our team',
  query: z.object({
    /** Those that are over, instead of those that go on. */
    ended: z.enum(['yes']).optional(),
    /** From the answer before: goes on from there. */
    after: z.uuid().optional(),
  }),
  response: z.object({
    recoveries: z
      .array(
        z.object({
          id: z.uuid(),
          /** The member whose account it is. */
          member: z.uuid(),
          /** Whether that is whoever asks. Then the others decide. */
          isYours: z.boolean(),
          state: z.enum(RECOVERY_STATES),
          /** When the state changes by itself: from then on it can be ended, or no longer. */
          until: z.iso.datetime().nullable(),
          opened: checked,
          /** Then somebody else has to agree. */
          isOpenedByYou: z.boolean(),
          objectedAt: z.iso.datetime().nullable(),
          approved: checked.nullable(),
          ended: step.nullable(),
        }),
      )
      .max(RECOVERIES_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

export const openRecovery = defineContract({
  method: 'POST',
  path: '/api/v1/staff/members/{id}/recoveries',
  summary: 'Begins to give a lost account back, and warns its member, for our team',
  params,
  /** With what the member wants to sign in from now on, and how we know that the account is theirs. */
  body: z.discriminatedUnion('by', [
    z.object({ by: z.literal('email'), email: emailAddress(), check: z.enum(RECOVERY_CHECKS) }),
    z.object({ by: z.literal('phone'), phone: mobileNumber(), check: z.enum(RECOVERY_CHECKS) }),
  ]),
  response: nothing,
});

export const approveRecovery = defineContract({
  method: 'POST',
  path: '/api/v1/staff/recoveries/{id}/approval',
  summary: 'Agrees as the second one that a lost account is given back, for our team',
  params,
  body: z.object({
    check: z.enum(RECOVERY_CHECKS),
    /** Whether they know that the member has said no. */
    knowsObjection: z.boolean(),
  }),
  response: nothing,
});

export const finishRecovery = defineContract({
  method: 'POST',
  path: '/api/v1/staff/recoveries/{id}/end',
  summary: 'Gives a lost account its new address or telephone, and closes every other way in',
  params,
  response: nothing,
});

export const dropRecovery = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/recoveries/{id}',
  summary: 'Leaves an account as it is, for our team',
  params,
  response: nothing,
});

export type RecoveriesWish = z.output<typeof listRecoveries.query>;
export type ListedRecoveries = z.output<typeof listRecoveries.response>;
export type RecoveryWish = z.output<typeof openRecovery.body>;
export type RecoveryApproval = z.output<typeof approveRecovery.body>;
