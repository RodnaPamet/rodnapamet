import { ROLES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { leavesAt, memberName, openSessions, suspension } from './fields.ts';

const name = memberName();

export const getProfile = defineContract({
  method: 'GET',
  path: '/api/v1/profile',
  summary: 'What stands on the page of your profile',
  response: z.object({
    /** Null until you have told us. Until then you may do no more than a visitor. */
    profile: z
      .object({
        name: z.string(),
        /** The day on which you turn 18. Null if that has been. */
        grownUpOn: z.iso.date().nullable(),
      })
      .nullable(),
    /** Whoever had an account on the old site and has no profile here yet, and what they were called there. */
    broughtOver: z.object({ name: z.string().nullable() }).nullable(),
    /** Where the profile is open, so that its page has to ask only once. */
    sessions: openSessions(),
    leavesAt: leavesAt(),
    suspension: suspension(),
    /** The roles whose rights you have here and now. Those of our team need both steps when you sign in. */
    roles: z.array(z.enum(ROLES)),
  }),
});

export const fillInProfile = defineContract({
  method: 'POST',
  path: '/api/v1/profile',
  summary: 'Tells us your name and how old you are',
  // Sent again it changes the name, but never the age.
  body: z.object({ name, bornOn: z.iso.date() }),
  response: z.object({
    outcome: z.enum(['filled_in', 'too_young']),
    /**
     * Whoever is under 14 can have no profile. Without a day here their account is gone and nobody is signed
     * in. One from the old site goes only on this day: a year is easily mistyped, and that account cannot be
     * made again.
     */
    leavesAt: leavesAt(),
  }),
});

export const changeName = defineContract({
  method: 'PUT',
  path: '/api/v1/profile/name',
  summary: 'Changes the name in your profile',
  body: z.object({ name }),
  response: z.object({}),
});

export type Suspension = NonNullable<OwnProfile['suspension']>;
export type OwnProfile = z.output<typeof getProfile.response>;
export type AboutMember = z.output<typeof fillInProfile.body>;
export type ProfileOutcome = z.output<typeof fillInProfile.response>;
