/**
 * What happens to each table when a member asks for a copy of their data or for its deletion, or
 * takes back a consent. By table name. Rule R18: a table without an entry fails the tests.
 */
export type DataHandling =
  | { readonly personal: false; readonly why: string }
  | {
      readonly personal: true;
      /** Column that says whose data it is. */
      readonly member: string;
      /** Whether the member's copy contains these rows. */
      readonly exported: boolean;
      /** "delete" removes the rows; "keep" leaves them, for the reason given. */
      readonly erased: 'delete' | 'keep';
      /** Rows with a consent go with it: this is the column that names it. */
      readonly withdrawn: 'keep' | { readonly consent: string };
      readonly why: string;
    };

export const DATA_HANDLING: Readonly<Record<string, DataHandling>> = {
  outbox: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Holds ids only, and is removed once delivered. An erasure must itself be delivered.',
  },
  delivery: {
    personal: false,
    why: 'Points at events in the outbox and says how their delivery goes.',
  },
  audit_log: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Shows who did what. After an erasure the id no longer leads to a person.',
  },
  idempotency_key: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Repeats answers the member already received, and expires within days.',
  },
  contact_message: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What somebody wrote to us. It is removed after 30 days in any case.',
  },
  member: {
    personal: true,
    member: 'id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The account itself: how to reach the member, and when the telephone last answered.',
  },
  password: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Only a hash, which would help nobody but somebody who wants to guess the password.',
  },
  session: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Says on which devices the member is signed in. It is removed when it ends.',
  },
  outside_identity: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'With which profile at Google or Apple the member signs in.',
  },
  address_proof: {
    personal: true,
    member: 'email',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'An address that somebody gave to sign up or to choose a new password. Gone after a day.',
  },
  phone_code: {
    personal: true,
    member: 'phone',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'A telephone number that somebody gave to sign in. Gone when the code is used, or after a day.',
  },
  contact_code: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'An address or a telephone that the member wants to add. Gone when the code is used, or after a day.',
  },
  former_contact: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The address and the telephone before a change, so that a stolen account can be taken back. Gone after eight days.',
  },
  authenticator: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The secret of an app. A copy of it in an export would open the account.',
  },
  recovery_code: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Like a password, and useless to anybody who does not have the code itself.',
  },
  half_session: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'That somebody signed in and still owes the second step. Gone when it is shown, or after a day.',
  },
  passkey: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Says on which devices the member has a key for signing in. The key itself never leaves them.',
  },
  account_notice: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What we wrote to the member about the second step. Gone after a week.',
  },
  account_recovery: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Who asked for a lost account, and who of the team decided what. Gone after a year.',
  },
  profile: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: "The name, and until they are 18 the day on which that is. We keep nobody's date of birth.",
  },
  departure: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'That the member has asked to be deleted, and on which day it happens.',
  },
  extra_allowance: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Of what a member may have more than others, such as space for a large collection.',
  },
  role_grant: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What our team lets the member do. The copy leaves out who gave it. Gone a year after its end.',
  },
  recovery_notice: {
    personal: true,
    member: 'recovery_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What we wrote about a recovery, and where. It goes with the recovery, or after a week.',
  },
  identity_code: {
    personal: true,
    member: 'email',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The address in the profile with which somebody came. Gone when the code is used, or after a day.',
  },
  rate_limit: {
    personal: false,
    why: 'Holds counters under a keyed hash, which leads to nobody, and is emptied within hours.',
  },
  consent_slip: {
    personal: true,
    member: 'phone',
    exported: false,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'The hash of a code. The telephone to which the code goes stays for a day at most, and not after an erasure.',
  },
  consent: {
    personal: true,
    member: 'member_id',
    exported: true,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Proof of what somebody has agreed to, until five years after its end. After an erasure the id no longer leads to a person.',
  },
  consent_withdrawal: {
    personal: true,
    member: 'consent_id',
    exported: true,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Proof that somebody has taken a consent back, and when. The consent says whose it was.',
  },
  news_reader: {
    personal: true,
    member: 'consent_id',
    exported: true,
    erased: 'delete',
    withdrawn: { consent: 'consent_id' },
    why: 'To whom we may write when there is something new. The consent says who agreed to it.',
  },
};
