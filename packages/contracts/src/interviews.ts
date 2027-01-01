import {
  CONSENT_WAYS,
  DECLARED,
  FILES_OF,
  INTERVIEW_FORMS,
  MENTIONED_NAME,
  MOST_SPEAKERS,
  RELATIONS,
  SHOWN_AS,
  STORY_KINDS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  chapters,
  heardAt,
  language,
  line,
  mutedMoments,
  settlement,
  textVersion,
  year,
} from './fields.ts';

export const keepInterview = defineContract({
  method: 'PUT',
  path: '/api/v1/archive/items/{id}/interview',
  summary: 'Keeps what has been told of a recorded interview so far. What is missing is deleted',
  params: z.object({ id: z.uuid() }),
  body: z.object({
    form: z.enum(INTERVIEW_FORMS).nullable(),
    /** Only of a story. */
    story: z.enum(STORY_KINDS).nullable(),
    chapters: chapters(),
    /** Everybody who can be heard, except whoever only asks. A speaker who is missing here loses their consent. */
    speakers: z
      .array(
        z.object({
          // You choose it, so that the same request sent twice is one speaker.
          id: z.uuid(),
          name: line(MENTIONED_NAME.max).min(MENTIONED_NAME.min),
          declared: z.enum(DECLARED),
          bornIn: year().nullable(),
          diedIn: year().nullable(),
          /** How old they were when they spoke. */
          age: z.int().min(1).max(130).nullable(),
          /** What they are to you. "self": you are the one who speaks. */
          relation: z.enum(RELATIONS),
          /** The settlement they are from. */
          home: settlement().nullable(),
          /** What everybody reads of them if they have not agreed to their name. */
          shownAs: z.enum(SHOWN_AS),
        }),
      )
      .max(MOST_SPEAKERS)
      .readonly(),
    /**
     * What nobody but you shall hear. In a recording that is not in this list nothing is muted. Without the list all
     * stays as it is.
     */
    muted: z
      .array(z.object({ file: z.uuid(), moments: mutedMoments() }))
      .max(FILES_OF.audio.most)
      .readonly()
      .optional(),
  }),
  response: z.object({}),
});

export const agreeToRecording = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/speakers/{speaker}/consent',
  summary: 'Writes down that somebody agrees that others hear the recording in which they speak',
  params: z.object({ id: z.uuid(), speaker: z.uuid() }),
  body: z.object({
    // You choose it, so that the same request sent twice is one consent.
    id: z.uuid(),
    /** "remembered": the speaker has died, and their family agrees. */
    purpose: z.enum(['recording', 'remembered']),
    textVersion: textVersion(),
    /** If they also agree that everybody reads their name and where they are from. */
    named: z.object({ id: z.uuid(), textVersion: textVersion() }).nullable(),
    language: language(),
    /** "tap" is your own consent. Otherwise somebody has said it, or has signed it. */
    way: z.enum(CONSENT_WAYS),
    /** Where in the recording they say it. */
    heard: heardAt().nullable(),
  }),
  /** The code is for the slip of whoever has agreed. With it they can take their consent back. */
  response: z.object({ code: z.string().nullable() }),
  status: 201,
});

export type InterviewBody = z.input<(typeof keepInterview)['body']>;
export type RecordingConsent = z.input<(typeof agreeToRecording)['body']>;
