import { REQUEST_SUBJECTS, REQUEST_WISHES } from '@rodnapamet/domain';
import { z } from 'zod';
import { CONTACT_LIMITS } from './contact.ts';
import { defineContract } from './contract.ts';
import { emailAddress, language, letterToken, line, lines } from './fields.ts';

/**
 * Somebody asks about personal data without an account. The answer is the same whether we have anything
 * about the person or not, so nobody finds that out here.
 */
export const sendDataRequest = defineContract({
  method: 'POST',
  path: '/api/v1/data-requests',
  summary: 'Asks about personal data without an account, once the link in our letter is opened',
  body: z
    .object({
      /** Made by the sender. The same request sent again, after an answer got lost, counts once. */
      id: z.uuid(),
      name: line(CONTACT_LIMITS.name),
      email: emailAddress(),
      /** Of the letters that follow. */
      language: language(),
      subject: z.enum(REQUEST_SUBJECTS),
      /** Whose data it is about, if not that of whoever asks. */
      personName: line(CONTACT_LIMITS.name).optional(),
      wish: z.enum(REQUEST_WISHES),
      details: lines(CONTACT_LIMITS.text),
    })
    .refine(({ subject, personName }) => (subject === 'self') === (personName === undefined), {
      path: ['personName'],
    }),
  response: z.object({ id: z.uuid() }),
  status: 202,
});

/** Says that the address is theirs. Doing it again changes nothing. */
export const confirmDataRequest = defineContract({
  method: 'POST',
  path: '/api/v1/data-requests/confirmations',
  summary: 'Hands a request about personal data to the team, with the link from our letter',
  body: z.object({ token: letterToken() }),
  response: z.object({
    /** How we call it in our letters. */
    number: z.string(),
    /** The last day for our answer. */
    answerBy: z.iso.date(),
  }),
});

export type DataRequest = z.output<typeof sendDataRequest.body>;
export type ConfirmedRequest = z.output<typeof confirmDataRequest.response>;
