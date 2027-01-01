import {
  CONSENT_WAYS,
  DECLARED,
  FILES_OF,
  INTERVIEW_FORMS,
  LONGEST_RECORDING,
  MENTIONED_NAME,
  MOST_SPEAKERS,
  MOST_SPOKEN,
  pageText,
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
  withoutEgn,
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

const transcript = () => z.string().max(MOST_SPOKEN);
const ofFile = { params: z.object({ id: z.uuid(), file: z.uuid() }) };

export const openTranscript = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/files/{file}/transcript',
  summary: 'What its contributor, or a program for them, has written down of a recording',
  ...ofFile,
  response: z.object({
    /** Null if nothing is written down. */
    text: transcript().nullable(),
    /** As far as a program has listened. Before the end of the file it goes on. Null if nobody has asked for one. */
    heardUntil: z.int().min(0).max(LONGEST_RECORDING).nullable(),
  }),
});

/**
 * It is a program on our own computers, so what is said goes nowhere else. Its text appears in `openTranscript` about ten
 * minutes at a time.
 */
export const askToHear = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/files/{file}/transcript/program',
  summary: 'Lets a program write down a recording of which nothing is written down yet',
  ...ofFile,
  response: z.object({}),
  status: 202,
});

export const stopHearing = defineContract({
  method: 'DELETE',
  path: '/api/v1/archive/items/{id}/files/{file}/transcript/program',
  summary: 'Tells that program to stop. What it has written down so far stays',
  ...ofFile,
  response: z.object({}),
});

/**
 * A line can begin with when it is said, as 2:35 or 1:02:35. Those who listen can then read along, and find it. A
 * page holds ten minutes, and without the times everything would have to fit onto the first one.
 */
export const keepTranscript = defineContract({
  method: 'PUT',
  path: '/api/v1/archive/items/{id}/files/{file}/transcript',
  summary: 'Keeps what somebody has written down of a recording that they have not sent yet',
  ...ofFile,
  /** With an empty text there is none. */
  body: z.object({ text: transcript().overwrite(pageText).refine(withoutEgn) }),
  response: z.object({}),
});

export type InterviewBody = z.input<(typeof keepInterview)['body']>;
export type RecordingConsent = z.input<(typeof agreeToRecording)['body']>;
