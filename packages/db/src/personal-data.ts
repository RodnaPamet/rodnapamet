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
      /** What the member's copy contains of these rows. */
      readonly exported: false | Copied;
      /** "delete" removes the rows; "keep" leaves them, for the reason given. */
      readonly erased: 'delete' | 'keep';
      /** Rows with a consent go with it: this is the column that names it. */
      readonly withdrawn: 'keep' | { readonly consent: string };
      readonly why: string;
    };

/**
 * How to read the values of a column. A "word" is one of a few that stand in our own code, "words" are
 * several of them, and "changes" are what somebody suggested for the page of a settlement, and "lines" for a text.
 */
export type CopiedAs =
  'text' | 'number' | 'moment' | 'day' | 'word' | 'words' | 'yesOrNo' | 'changes' | 'lines';

/** Columns with ids and hashes tell a member nothing, and are left out without a word. */
interface Copied {
  readonly columns: Readonly<Record<string, CopiedAs>>;
  /** Which others the copy lacks, and why. */
  readonly leftOut?: Readonly<Record<string, string>>;
  /** Why the heirs of a member who has died do not get these rows, or false if they do. */
  readonly withheldFromHeirs: false | string;
}

/** Helps nobody but somebody who wants to sign in in the same way. */
const ENTRANCE = 'Says how the member signed in, which nobody else has to know.';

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
    exported: {
      columns: { created_at: 'moment', action: 'word', purpose: 'word', settlement: 'text' },
      leftOut: {
        reason: 'May speak of somebody else.',
        subject_type: 'Follows from the action.',
      },
      withheldFromHeirs: 'Says when they did what here, which nobody else has to know.',
    },
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Shows who did what, and to whom. After an erasure the id no longer leads to a person.',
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
    exported: {
      columns: {
        created_at: 'moment',
        name: 'text',
        email: 'text',
        text: 'text',
        language: 'word',
        handed_over_at: 'moment',
        acknowledged_at: 'moment',
      },
      withheldFromHeirs: 'Messages are not given out, because they speak of others too.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What somebody wrote to us. It is removed after 30 days in any case.',
  },
  member: {
    personal: true,
    member: 'id',
    exported: {
      columns: {
        created_at: 'moment',
        email: 'text',
        phone: 'text',
        phone_proved_at: 'moment',
        wrong_names: 'number',
        language: 'word',
      },
      withheldFromHeirs: false,
    },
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
    exported: {
      columns: {
        created_at: 'moment',
        kind: 'word',
        device: 'text',
        both_steps: 'yesOrNo',
        last_used_at: 'moment',
        expires_at: 'moment',
        ends_at: 'moment',
      },
      leftOut: { idle_seconds: 'Is what makes the end above move.' },
      withheldFromHeirs: ENTRANCE,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Says on which devices the member is signed in. It is removed when it ends.',
  },
  outside_identity: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { created_at: 'moment', provider: 'word', subject: 'text' },
      withheldFromHeirs: ENTRANCE,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'With which profile at Google or Apple the member signs in.',
  },
  data_request: {
    personal: true,
    member: 'email',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What somebody asked without an account. Nobody has proved to the account that it was them. One that we still owe an answer stays until it has one.',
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
    exported: {
      columns: {
        created_at: 'moment',
        changed: 'word',
        email: 'text',
        phone: 'text',
        until: 'moment',
        written_at: 'moment',
        texted_at: 'moment',
      },
      withheldFromHeirs: 'An earlier address or number can belong to somebody else by now.',
    },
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
  push_device: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { added_at: 'moment', platform: 'word' },
      leftOut: { token: 'Is what messages to this telephone are sent to.' },
      withheldFromHeirs: ENTRANCE,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'To which telephones we may send messages. Gone as soon as the member signs out there.',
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
    exported: {
      columns: { created_at: 'moment', device: 'text', used_at: 'moment' },
      leftOut: {
        credential: 'Names the key for the device that holds it.',
        counter: 'Is a number that the device sends.',
        asked_at: 'Is a moment before the last use.',
      },
      withheldFromHeirs: ENTRANCE,
    },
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
    exported: {
      columns: {
        opened_at: 'moment',
        opened_check: 'word',
        objected_at: 'moment',
        approved_at: 'moment',
        approved_check: 'word',
        finished_at: 'moment',
        dropped_at: 'moment',
      },
      leftOut: {
        email: 'May belong to somebody else, who only said that the account is theirs.',
        phone: 'May belong to somebody else as well.',
      },
      withheldFromHeirs: 'Is about whoever asked for the account, and that may be somebody else.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Who asked for a lost account, and who of the team decided what. Gone after a year.',
  },
  profile: {
    personal: true,
    member: 'member_id',
    exported: { columns: { name: 'text', grown_up_on: 'day' }, withheldFromHeirs: false },
    erased: 'delete',
    withdrawn: 'keep',
    why: "The name, and until they are 18 the day on which that is. We keep nobody's date of birth.",
  },
  departure: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { due_at: 'moment', items_stay: 'yesOrNo' },
      withheldFromHeirs: 'Is about their own request, and they know of it.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'That the member has asked to be deleted, on which day it happens, and whether their public items stay.',
  },
  old_account: {
    personal: true,
    member: 'member_id',
    exported: { columns: { name: 'text' }, withheldFromHeirs: false },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Whose an account on the old site is now, and the name there until its owner has filled in theirs.',
  },
  extra_allowance: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { granted_at: 'moment', kind: 'word', amount: 'number', until: 'moment' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Of what a member may have more than others, such as space for a large collection.',
  },
  role_grant: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        granted_at: 'moment',
        role: 'word',
        settlement: 'text',
        shown_as: 'text',
        ended_at: 'moment',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What our team lets the member do. The copy leaves out who gave it. Gone a year after its end.',
  },
  suspension: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        began_at: 'moment',
        ground: 'word',
        cause: 'word',
        explanation: 'text',
        until: 'moment',
        ended_at: 'moment',
      },
      withheldFromHeirs: 'It is between the member and our team.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Why an account was closed for some time. The copy leaves out who decided it. Gone a year after its end.',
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
  area: {
    personal: false,
    why: 'Regions, municipalities and the lands abroad, which everybody may read.',
  },
  settlement: {
    personal: false,
    why: 'Towns and villages, which everybody may read. Who lives there is not said.',
  },
  settlement_name: {
    personal: false,
    why: 'What towns and villages are and were called, which everybody may read.',
  },
  settlement_search: {
    personal: false,
    why: 'The names of towns and villages once more, as a search needs them.',
  },
  settlement_version: {
    personal: false,
    why: 'What the page of a town or village told and tells. Who suggested a change stands in "correction".',
  },
  correction: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        sent_at: 'moment',
        settlement: 'text',
        changes: 'changes',
        source: 'text',
        state: 'word',
        decided_at: 'moment',
        reason: 'text',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What a member suggested for a page. If accepted, the page keeps it without the name. The copy leaves out who decided it.',
  },
  notification: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { created_at: 'moment', kind: 'word', settlement: 'text', seen_at: 'moment' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What became of what the member brought or suggested. Kept for a year.',
  },
  notification_round: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'That a letter with notifications went out, and when, so that none goes twice. Kept for a year.',
  },
  notification_delivery: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Which notification still has to go out, and which letter told it. Goes with the notification.',
  },
  notification_wish: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { topic: 'word', channel: 'word', pace: 'word' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'How often the member wants to hear of something.',
  },
  quiet_hours: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { time_zone: 'text', from_hour: 'number', until_hour: 'number' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'When the member wants no letters.',
  },
  missing_place: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        sent_at: 'moment',
        name: 'text',
        kind: 'word',
        status: 'word',
        near: 'text',
        latitude: 'number',
        longitude: 'number',
        history: 'text',
        source: 'text',
        state: 'word',
        decided_at: 'moment',
        reason: 'text',
        became: 'text',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Shows what a member did for the list of places. The page that came of it stays. The copy leaves out who decided it.',
  },
  archive_item: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        begun_at: 'moment',
        kind: 'word',
        state: 'word',
        title: 'text',
        description: 'text',
        dated: 'text',
        calendar: 'word',
        holder: 'word',
        institution: 'text',
        source: 'text',
        rights: 'word',
        rights_note: 'text',
        language: 'text',
        interview: 'word',
        story: 'word',
        shows_living: 'yesOrNo',
        watched: 'yesOrNo',
        changed_at: 'moment',
        sent_at: 'moment',
        published_at: 'moment',
      },
      leftOut: {
        date_edtf: 'The same date as in the words of the member, written for computers.',
        earliest: 'Follows from the date.',
        latest: 'Follows from the date.',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What a member put into the archive, with what they wrote about it. It goes when they leave. The copy leaves out who decided the calendar.',
  },
  item_review: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Who of our team looks at an item at this moment. It counts for a day, and the item itself says that it waits.',
  },
  item_decision: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { decided_at: 'moment', outcome: 'word', reasons: 'words', words: 'text' },
      leftOut: { checks: 'What our team has looked at before everybody could see the item.' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What our team has decided about an item of a member, and why it went back. The copy leaves out who decided it.',
  },
  item_takedown: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        taken_down_at: 'moment',
        ground: 'word',
        cause: 'word',
        explanation: 'text',
        ended_at: 'moment',
      },
      withheldFromHeirs: 'It is between the member and our team.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Why our team has taken down something of a member. The copy leaves out who did it. Gone a year after its end.',
  },
  item_seal: {
    personal: true,
    member: 'member_id',
    exported: false,
    erased: 'keep',
    withdrawn: 'keep',
    why: 'What may be evidence of a crime against somebody, until the police have it or a year has passed. The law asks us to tell them what we know, also when whoever brought it has left us. We do not tell a member that there is a seal: it could warn the wrong person.',
  },
  report: {
    personal: true,
    member: 'email',
    exported: false,
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What somebody without an account says about an item. Nobody has proved that the address is theirs, and the contributor of the item must not learn who it was. Name and address go with the account that has the address, all of it with the item or a year after our last answer.',
  },
  item_views: {
    personal: true,
    member: 'member_id',
    exported: { columns: { views: 'number' }, withheldFromHeirs: false },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'How often an item of a member was looked at. Nobody can tell from it who looked.',
  },
  item_link: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { made_at: 'moment', ends_at: 'moment', opened_at: 'moment' },
      withheldFromHeirs: 'Says to whom the member showed what was not public.',
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The ways to items that are not public, for one other member each. Goes too if that member leaves.',
  },
  archive_item_settlement: {
    personal: true,
    member: 'member_id',
    exported: { columns: { settlement: 'text' }, withheldFromHeirs: false },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'The places that the items of a member are about.',
  },
  archive_file: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        begun_at: 'moment',
        position: 'number',
        type: 'text',
        size: 'number',
        state: 'word',
        fault: 'word',
        width: 'number',
        height: 'number',
        pages: 'number',
        seconds: 'number',
        arrived_at: 'moment',
        checked_at: 'moment',
        brought_at: 'moment',
        transcript: 'text',
      },
      leftOut: {
        upload: 'Under which number our storage waits for the file.',
        touched_at: 'When the last part was sent. It only tells when we stop waiting.',
        hidden:
          'Round places in a picture that others do not see. They tell nothing of the member.',
        veiled: 'Which of these places our copies hide already.',
        muted:
          'From when to when others hear nothing in a recording. It tells nothing of the member.',
        silenced: 'Of which of these moments our copy is silent already.',
        reading: 'Whether a program has read what is written in it.',
        heard_until: 'How far a program has got that writes down what is said in it.',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Which files belong to the items of a member. The files and their copies are removed from the storage within two hours after their row is gone.',
  },
  archive_page: {
    personal: false,
    why: 'How large the pages of a book are of which we have drawn pictures. They go with its file.',
  },
  archive_text: {
    personal: false,
    why: 'What a program has read in a file. The contributor gets the file itself, and the text goes with it.',
  },
  text_version: {
    personal: false,
    why: 'What people have made of such a text together. Who put what right is in "text_correction". The text stays without them.',
  },
  text_correction: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        sent_at: 'moment',
        page: 'number',
        changes: 'lines',
        is_whole: 'yesOrNo',
        state: 'word',
        decided_at: 'moment',
        reason: 'text',
      },
      leftOut: {
        version: 'Which version of the text the member had before them.',
        became: 'Which version of the text has it now.',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What a member suggested for the text of a page. If accepted, the text keeps it without the name. The copy leaves out who decided it.',
  },
  person_mention: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        role: 'word',
        name: 'text',
        declared: 'word',
        born_in: 'number',
        died_in: 'number',
        x: 'number',
        y: 'number',
        second: 'number',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Whom a member has named in an item, in their own words. The copy leaves out who else says that somebody has died.',
  },
  recognition: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        sent_at: 'moment',
        name: 'text',
        born_in: 'number',
        died_in: 'number',
        known_from: 'word',
        x: 'number',
        y: 'number',
        agreed_at: 'moment',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Whom a member recognises in a picture of somebody else, until it is decided. Then it is a "person_mention" that does not say who it was.',
  },
  speaker: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        position: 'number',
        age: 'number',
        relation: 'word',
        home: 'text',
        shown_as: 'word',
        heard_from: 'number',
        heard_to: 'number',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'What a member told of those who speak in a recording. Their names are in "person_mention". Whoever takes their consent back is not seen any more, because the whole recording is hidden.',
  },
  recording_chapter: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: { second: 'number', question: 'number', title: 'text' },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Where the questions and stories in a recording begin, and what the member calls them.',
  },
  steward_application: {
    personal: true,
    member: 'member_id',
    exported: {
      columns: {
        sent_at: 'moment',
        settlement: 'text',
        why: 'text',
        shown_as: 'text',
        state: 'word',
        decided_at: 'moment',
        reason: 'text',
      },
      withheldFromHeirs: false,
    },
    erased: 'delete',
    withdrawn: 'keep',
    why: 'Who wants to look after a place, and why. The copy leaves out who decided. Gone a year after the decision.',
  },
  archive_entry: {
    personal: false,
    why: 'Holds of a published item only what everybody reads on its page, and is gone in the same moment as the item.',
  },
  yearly_figure: {
    personal: false,
    why: 'Says how often something happened in a year, and not to whom.',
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
    exported: {
      columns: {
        given_at: 'moment',
        purpose: 'word',
        text_version: 'number',
        language: 'word',
        way: 'word',
      },
      withheldFromHeirs: false,
    },
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Proof of what somebody has agreed to, until five years after its end. After an erasure the id no longer leads to a person.',
  },
  consent_withdrawal: {
    personal: true,
    member: 'consent_id',
    exported: { columns: { withdrawn_at: 'moment', way: 'word' }, withheldFromHeirs: false },
    erased: 'keep',
    withdrawn: 'keep',
    why: 'Proof that somebody has taken a consent back, and when. The consent says whose it was.',
  },
  news_reader: {
    personal: true,
    member: 'consent_id',
    exported: { columns: { email: 'text' }, withheldFromHeirs: false },
    erased: 'delete',
    withdrawn: { consent: 'consent_id' },
    why: 'To whom we may write when there is something new. The consent says who agreed to it.',
  },
};
