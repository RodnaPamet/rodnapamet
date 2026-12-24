/** In a browser, or in our app on a telephone that few others touch. */
export type SessionKind = 'web' | 'app';

/**
 * How many days somebody stays signed in: "idle" without coming back, and "longest" in any case. Many of
 * our members are old and seldom come. Whatever could do harm asks them to sign in again first: see FRESH_MINUTES.
 */
export const SESSION_DAYS: Readonly<
  Record<SessionKind, { readonly idle: number; readonly longest: number }>
> = {
  web: { idle: 30, longest: 180 },
  app: { idle: 90, longest: 365 },
};

/**
 * For how many minutes after signing in somebody may do what could cost them their account. A telephone
 * that was left on a table is signed in too.
 */
export const FRESH_MINUTES = 15;

/** For how many days a changed account can be taken back with the old address. */
export const TAKE_BACK_DAYS = 7;

/** For how many days a member can say no before our team gives their account a new address or number. */
export const RECOVERY_DAYS = 7;

/** Within how many days of the approval that has to happen. After that the reasons for it are old. */
export const RECOVERY_OPEN_DAYS = 30;

/**
 * How many days pass before an account goes whose member wants to leave. More than TAKE_BACK_DAYS, so that
 * whoever gets their account back from a thief still finds it.
 */
export const LEAVING_DAYS = 14;

/** More devices than anybody has. When one more signs in, the one that was idle for longest is out. */
export const MOST_SESSIONS = 50;

/** For how many minutes a question to a passkey can be answered. */
export const PASSKEY_MINUTES = 5;

/** More passkeys than anybody needs. */
export const MOST_PASSKEYS = 20;

const BROWSERS = [
  // Most browsers also claim to be Chrome and Safari, so those come last.
  [/\bEdg(?:e|A|iOS)?\//u, 'Edge'],
  [/\b(?:OPR|OPT|Opera)\//u, 'Opera'],
  [/\bSamsungBrowser\//u, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//u, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//u, 'Chrome'],
  [/\bSafari\//u, 'Safari'],
] as const;
const SYSTEMS = [
  [/\biPhone\b/u, 'iPhone'],
  [/\biPad\b/u, 'iPad'],
  // Says that it is Linux as well.
  [/\bAndroid\b/u, 'Android'],
  [/\bWindows\b/u, 'Windows'],
  [/\bMacintosh\b/u, 'Mac'],
  [/\bCrOS\b/u, 'ChromeOS'],
  [/\bLinux\b/u, 'Linux'],
] as const;

/**
 * A few words by which somebody recognises a browser, from what it says about itself. Everything else
 * that it says would only help to follow people around, so it is not kept.
 */
export const deviceOf = (userAgent: string): string =>
  [BROWSERS, SYSTEMS]
    .map((names) => names.find(([pattern]) => pattern.test(userAgent))?.[1])
    .filter(Boolean)
    .join(', ');
