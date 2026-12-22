/** So many requests in so many seconds. */
interface Limit {
  readonly requests: number;
  readonly seconds: number;
}

/** How often one caller may ask, or why that does not matter. */
export type RateLimit = Limit | { readonly unlimited: string };

/**
 * How often people may ask who have nothing in common but what they ask about. Without `free` a single
 * one of them can use up all of it. With it, only so many requests come for nothing, and each one after
 * them costs whoever sends it a small task.
 */
export interface SharedLimit {
  readonly limit: Limit;
  readonly free?: number;
}

export const perMinute = (requests: number): Limit => ({ requests, seconds: 60 });
export const perHour = (requests: number): Limit => ({ requests, seconds: 3600 });
export const perDay = (requests: number): Limit => ({ requests, seconds: 86_400 });
