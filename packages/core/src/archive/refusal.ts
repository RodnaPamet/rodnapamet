import { Refusal } from '@rodnapamet/contracts';

/** What of a request cannot be as it is, by the names of its parts. */
export const refusal = (parts: readonly string[]): Refusal =>
  new Refusal('bad_request', { fields: parts.map((part) => `body.${part}`) });
