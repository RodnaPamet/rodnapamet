/** How often one caller may ask, or why that does not matter. */
export type RateLimit =
  { readonly requests: number; readonly seconds: number } | { readonly unlimited: string };

export const perMinute = (requests: number): RateLimit => ({ requests, seconds: 60 });
export const perHour = (requests: number): RateLimit => ({ requests, seconds: 3600 });
export const perDay = (requests: number): RateLimit => ({ requests, seconds: 86_400 });
