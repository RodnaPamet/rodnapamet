import type { Shown } from '@rodnapamet/domain';
import type { z } from 'zod';

/**
 * Marks a part of an answer as data about a person. A handler can then return only what redact() has
 * made: anything else does not compile. While the server runs it is the same schema.
 */
export const aboutPerson = <S extends z.ZodObject>(schema: S) =>
  schema as unknown as z.ZodType<z.output<S>, Shown<z.input<S>>>;
