import { containsEgn, isEmailAddress } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';

/** Longest texts that the form takes. The page says so before somebody writes more. */
export const CONTACT_LIMITS = { name: 100, email: 254, text: 4000 } as const;

const withoutEgn = (text: string) => !containsEgn(text);
const LINE = /^[^\p{Cc}\p{Zl}\p{Zp}]+$/u;
const LINES = /^(?:[^\p{Cc}]|[\t\n\r])+$/u;

/** What somebody writes to us with the form, with or without an account. */
export const sendContactMessage = defineContract({
  method: 'POST',
  path: '/api/v1/contact-messages',
  summary: 'Sends a message to the team, which answers by e-mail',
  body: z.object({
    /** Made by the sender. The same message sent again, after an answer got lost, counts once. */
    id: z.uuid(),
    name: z.string().trim().max(CONTACT_LIMITS.name).regex(LINE).refine(withoutEgn),
    email: z.string().trim().toLowerCase().max(CONTACT_LIMITS.email).refine(isEmailAddress),
    text: z.string().trim().max(CONTACT_LIMITS.text).regex(LINES).refine(withoutEgn),
    /** Of the page, and so of the letter that says that the message has arrived. */
    language: z.enum(['bg', 'en']),
  }),
  response: z.object({ id: z.uuid() }),
  status: 202,
});

export type ContactMessage = z.output<typeof sendContactMessage.body>;
