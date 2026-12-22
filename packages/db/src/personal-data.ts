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
      readonly withdrawn: 'delete' | 'keep';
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
  rate_limit: {
    personal: false,
    why: 'Holds counters under a keyed hash, which leads to nobody, and is emptied within hours.',
  },
};
