import { ANSWER_WORDS, REPORT_KINDS, REPORT_OUTCOMES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { emailAddress, language, lines, REPORTS_AT_ONCE } from './fields.ts';
import { answered, objected } from './reported.ts';
import { facts } from './told.ts';

const params = z.object({ id: z.uuid() });
const outcome = z.enum(REPORT_OUTCOMES);

const listed = z.object({
  id: z.uuid(),
  /** How we call it in our letters. */
  number: z.string(),
  kind: z.enum(REPORT_KINDS),
  sentAt: z.iso.datetime(),
  /** Since when it waits for us. Null once we have answered. */
  waitsSince: z.iso.datetime().nullable(),
  /** Whether it waits, or has waited, because somebody does not agree with our answer. */
  isObjectedTo: z.boolean(),
  /** What came of it, as we have said last. */
  outcome: outcome.nullable(),
  item: z.object({
    ...{ id: z.uuid(), kind: facts.kind, title: z.string().nullable() },
    /** Whether everybody sees it now. */
    isShown: z.boolean(),
  }),
});

/** What has to be answered, and nothing of who has sent it or what they wrote. */
export const listReports = defineContract({
  method: 'GET',
  path: '/api/v1/staff/reports',
  summary: 'Lists the reports about items in the archive that this member of our team may answer',
  query: z.object({
    /** Those that we have answered, instead of those that wait. */
    answered: z.enum(['yes']).optional(),
    after: z.uuid().optional(),
  }),
  response: z.object({
    /** The one that has waited longest first. Of those that are answered the latest first. */
    reports: z.array(listed).max(REPORTS_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** Whoever reports has sent it to us to read. That it was opened, and by whom, stands in the record. */
export const openReport = defineContract({
  method: 'POST',
  path: '/api/v1/staff/reports/{id}/openings',
  summary: 'Shows our team what somebody says about an item in the archive',
  params,
  response: listed.extend({
    explanation: z.string(),
    name: z.string().nullable(),
    email: emailAddress().nullable(),
    /** In which our answer should be. */
    language: language(),
    /** When it has hidden the item, before one of us had looked. */
    hidAt: z.iso.datetime().nullable(),
    answers: z.array(answered).max(2),
    objection: objected.nullable(),
    /** Whether somebody else of us has to answer, because the first answer was theirs. */
    needsAnother: z.boolean(),
    /** What can be answered while the item is as it is now. Nothing once it is answered for good. */
    outcomes: z.array(outcome).max(REPORT_OUTCOMES.length),
  }),
});

export const answerReport = defineContract({
  method: 'POST',
  path: '/api/v1/staff/reports/{id}/answer',
  summary: 'Answers a report, or an objection to our answer, which then is the last word',
  params,
  body: z.object({ outcome, answer: lines(ANSWER_WORDS.max).min(ANSWER_WORDS.min) }),
  response: z.object({}),
});

export type ListedReports = z.output<typeof listReports.response>;
export type ReportsWish = z.output<(typeof listReports)['query']>;
export type OpenedReport = z.output<typeof openReport.response>;
export type ReportAnswer = z.output<typeof answerReport.body>;
