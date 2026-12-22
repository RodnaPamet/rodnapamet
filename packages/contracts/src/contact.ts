import { z } from 'zod';
import { defineContract } from './contract.ts';
import { EMAIL_LENGTH, emailAddress, language, line, withoutEgn } from './fields.ts';

/** Longest texts that the form takes. The page says so before somebody writes more. */
export const CONTACT_LIMITS = { name: 100, email: EMAIL_LENGTH, text: 4000 } as const;

const LINES = /^(?:[^\p{Cc}]|[\t\n\r])+$/u;

/** What somebody writes to us with the form, with or without an account. */
export const sendContactMessage = defineContract({
  method: 'POST',
  path: '/api/v1/contact-messages',
  summary: 'Sends a message to the team, which answers by e-mail',
  body: z.object({
    /** Made by the sender. The same message sent again, after an answer got lost, counts once. */
    id: z.uuid(),
    name: line(CONTACT_LIMITS.name),
    email: emailAddress(),
    text: z.string().trim().max(CONTACT_LIMITS.text).regex(LINES).refine(withoutEgn),
    /** Of the letter that says that the message has arrived. */
    language: language(),
  }),
  response: z.object({ id: z.uuid() }),
  status: 202,
});

export type ContactMessage = z.output<typeof sendContactMessage.body>;
