import type { Decision, ToldInterview } from '@rodnapamet/core/archive';

/** A consent with its time as the API writes it. */
export const withGivenAt = <Consent extends { readonly givenAt: Date }>(consent: Consent) => ({
  ...consent,
  givenAt: consent.givenAt.toISOString(),
});

/** Whoever speaks in a recording, and how they have agreed. */
export const speakersOf = ({ speakers }: Pick<ToldInterview, 'speakers'>) =>
  speakers.map(({ who, consent }) => ({ who, consent: consent && withGivenAt(consent) }));

export const withDecidedAt = (decision: Decision) => ({
  ...decision,
  decidedAt: decision.decidedAt.toISOString(),
});
