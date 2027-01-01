import { REPORT_KINDS, REPORT_WORDS } from '@rodnapamet/domain';
import { z } from 'zod';
import { CONTACT_LIMITS } from './contact.ts';
import { defineContract } from './contract.ts';
import { emailAddress, language, letterToken, line, lines } from './fields.ts';

/** How we call a report when we write about it. */
const number = z.string();

/** Whether nobody can see the item in the archive now. */
const isHidden = z.boolean();

/** Anybody says that something is wrong with an item that everybody can see. */
export const sendReport = defineContract({
  method: 'POST',
  path: '/api/v1/reports',
  summary: 'Says that something is wrong with an item in the archive, without an account',
  body: z.object({
    /** Made by the sender. The same report sent again, after an answer got lost, counts once. */
    id: z.uuid(),
    item: z.uuid(),
    kind: z.enum(REPORT_KINDS),
    explanation: lines(REPORT_WORDS.max).min(REPORT_WORDS.min),
    /** Only if they want us to know. */
    name: line(CONTACT_LIMITS.name).min(1).optional(),
    /** Only if they want a letter. */
    email: emailAddress().optional(),
    /** Of the letters that follow. */
    language: language(),
    /** That they believe what they write. */
    isTrue: z.literal(true),
  }),
  response: z.object({
    number,
    /** The end of the link to the page about this report. Without an account it is the only key. */
    receipt: z.string(),
    isHidden,
  }),
  status: 202,
});

/** What has become of a report. Whoever has the link may know, without an account. */
export const openReceipt = defineContract({
  method: 'POST',
  path: '/api/v1/reports/receipts',
  summary: 'Says what has become of a report, with the link from its receipt',
  body: z.object({ token: letterToken() }),
  response: z.object({
    number,
    sentAt: z.iso.datetime(),
    kind: z.enum(REPORT_KINDS),
    isHidden,
  }),
});

export type Report = z.output<typeof sendReport.body>;
export type SentReport = z.output<typeof sendReport.response>;
export type Receipt = z.output<typeof openReceipt.response>;
