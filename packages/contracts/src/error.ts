import { z } from 'zod';
import type { Task } from './task.ts';

/** Every way a request can fail, with its HTTP status. Clients switch on the code, never on text. */
export const ERROR_CODES = {
  bad_request: 400,
  unauthenticated: 401,
  /** Signed in, but too long ago for this. */
  sign_in_again: 401,
  /** One thing was right, and this member shows two. */
  second_step: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  task_required: 428,
  rate_limited: 429,
  internal: 500,
  unavailable: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/** For developers who read an answer. People get a text in their language, chosen by the code. */
const EXPLANATIONS: Record<ErrorCode, string> = {
  bad_request: 'The request does not match its contract.',
  unauthenticated: 'Sign in first.',
  sign_in_again: 'Sign in again first. This needs a session that has just begun.',
  second_step: 'Send a code from the authenticator app, or a recovery code, with this id.',
  forbidden: 'This account may not do that.',
  not_found: 'There is nothing here, or nothing that you may see.',
  conflict: 'Something else happened to this in the meantime.',
  too_large: 'The request is too large.',
  task_required: 'Send this again with the answer to the task.',
  rate_limited: 'Too many requests. Try again later.',
  internal: 'Something broke on our side.',
  unavailable: 'A part of the service is down. Try again soon.',
};

export const errorBody = z.object({
  error: z.object({
    code: z.enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]]),
    message: z.string(),
    /** Name it when you report a problem: it leads to our record of what happened. */
    requestId: z.string(),
    /** Which fields were wrong. Names only: values could be personal. */
    fields: z.array(z.string()).optional(),
    /** What to find out first. Our clients do it by themselves: see task.ts. */
    task: z.object({ challenge: z.string(), zeros: z.number().int() }).optional(),
    /** What the code from the app is for: see second-step.ts. */
    secondStep: z.object({ id: z.uuid() }).optional(),
    /** The item of the archive that has the very same file already. */
    duplicateOf: z.uuid().optional(),
  }),
});

export type ErrorBody = z.infer<typeof errorBody>;

export interface Details {
  readonly fields?: readonly string[];
  /** Seconds after which it makes sense to ask again. */
  readonly retryAfter?: number;
  readonly task?: Task;
  readonly secondStep?: { readonly id: string };
  readonly duplicateOf?: string;
}

/** A request that is refused, thrown by whoever notices. Everything else that is thrown is "internal". */
export class Refusal extends Error {
  override readonly name = 'Refusal';
  readonly code: ErrorCode;
  readonly details: Details;

  constructor(code: ErrorCode, details: Details = {}) {
    super(EXPLANATIONS[code]);
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return ERROR_CODES[this.code];
  }

  toBody(requestId: string): ErrorBody {
    const { fields, task, secondStep, duplicateOf } = this.details;
    return {
      error: {
        code: this.code,
        message: this.message,
        requestId,
        ...(fields && { fields: [...fields] }),
        ...(task && { task }),
        ...(secondStep && { secondStep }),
        ...(duplicateOf && { duplicateOf }),
      },
    };
  }
}
