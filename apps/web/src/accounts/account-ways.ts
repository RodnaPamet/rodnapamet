export type Field = 'email' | 'password' | 'repeat';

export interface Way {
  readonly fields: readonly Field[];
  /** Replaces something that is there already. */
  readonly method?: 'POST' | 'PUT';
  /** A letter follows, in the language of the page. */
  readonly sendsLetter?: true;
  /** The page was opened from a letter, and proves it with what stands behind the # there. */
  readonly needsLink?: true;
  /** Whether somebody is signed in with this browser afterwards. */
  readonly signsIn?: boolean;
}

/** The forms for accounts: what each asks for and what follows. */
export const WAYS = {
  signIn: { fields: ['email', 'password'], signsIn: true },
  signUp: { fields: ['email', 'password', 'repeat'], sendsLetter: true },
  confirm: { fields: ['password'], needsLink: true, signsIn: true },
  forgotten: { fields: ['email'], sendsLetter: true },
  newPassword: { fields: ['password', 'repeat'], needsLink: true, signsIn: false },
  /** Asks for nothing, but a program that only follows links must not do it. */
  stop: { fields: [], needsLink: true },
  /** For our news nobody needs an account. */
  news: { fields: ['email'], sendsLetter: true },
  confirmNews: { fields: [], needsLink: true },
  change: { fields: ['password', 'repeat'], method: 'PUT' },
} as const satisfies Record<string, Way>;

export type AccountWay = keyof typeof WAYS;
