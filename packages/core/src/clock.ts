/** What time it is. Whoever needs to know asks for one of these, so that a test can set it. */
export interface Clock {
  readonly now: () => Date;
}

export const systemClock: Clock = { now: () => new Date() };
