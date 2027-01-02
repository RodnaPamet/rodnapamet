import {
  addAuthenticator,
  addGiver,
  addPasskey,
  agreeToPicture,
  agreeToRecording,
  announceFile,
  answerDataRequest,
  answerReport,
  applyForStewardship,
  approveRecovery,
  askForAddresses,
  askForCode,
  askForContactCode,
  askForNewPassword,
  askForNews,
  askPasskey,
  askToHear,
  beginItem,
  beginPasskey,
  changeContact,
  changeName,
  changePassword,
  confirmDeath,
  confirmAuthenticator,
  confirmDataRequest,
  confirmSignUp,
  copyAccount,
  copyForHeirs,
  correctAge,
  correctText,
  coverInReview,
  decideCorrection,
  decideMissingPlace,
  decideReview,
  decideStewardApplication,
  decideTextCorrection,
  dismissSteward,
  dropRecovery,
  endOtherSessions,
  endSession,
  extendDataRequest,
  fileHasArrived,
  fillInProfile,
  findConsents,
  findMember,
  finishRecovery,
  finishSignIn,
  finishSignInInApp,
  getAccount,
  getHealth,
  getProfile,
  getReadiness,
  giveBackReview,
  giveConsent,
  giveRole,
  giveSpace,
  goToProvider,
  hideStewardName,
  joinNews,
  keepDraft,
  orderFiles,
  keepInterview,
  keepTranscript,
  leave,
  liftSuspension,
  listActs,
  listConsents,
  listCorrections,
  listDataRequests,
  listMissingPlaces,
  listOwnCorrections,
  getNotificationWishes,
  listNotifications,
  listOwnItems,
  listOwnMissingPlaces,
  listOwnStewardships,
  listOwnTextCorrections,
  listPlacePoints,
  listDeaths,
  listFigures,
  listRecoveries,
  listReports,
  listReviews,
  listSessions,
  listStewardApplications,
  listTakedowns,
  listTextCorrections,
  listTextVersions,
  listVersions,
  objectToRecovery,
  registerPhone,
  seeNotifications,
  setNotificationWishes,
  stopNotifications,
  objectToAnswer,
  openDeath,
  openDataRequest,
  openManifest,
  openMember,
  openOwnItem,
  openPlacePage,
  openRecovery,
  openReview,
  openReceipt,
  openReport,
  openSlip,
  openText,
  openTranscript,
  meetRecording,
  playPart,
  readPage,
  readReviewedPage,
  removeAuthenticator,
  removeContact,
  removeFile,
  removeItem,
  removePasskey,
  renewRecoveryCodes,
  reportDeath,
  restoreText,
  restoreVersion,
  returnFromProvider,
  searchArchive,
  searchPages,
  searchPlaces,
  sendContactMessage,
  sendDataRequest,
  sealItem,
  sendReport,
  sendItem,
  setNewPassword,
  showFile,
  showPage,
  showReviewedFile,
  signIn,
  signInWithApp,
  signInWithCode,
  signInWithCodeInApp,
  signInWithMailedCode,
  signInWithPasskey,
  signInWithProvider,
  signOut,
  signUp,
  stay,
  stepDown,
  stopHearing,
  suggestCorrection,
  suspendMember,
  takeBackConsent,
  takeBackForCaller,
  takeBackWithSlip,
  takeDownItem,
  takeItemBack,
  takeReview,
  takeRole,
  tellOfMissingPlace,
  type Contract,
  type Question,
  totalsOfArchive,
  listLinks,
  lookThrough,
  openLink,
  playSharedPart,
  shareItem,
  showSharedPage,
  visitItem,
  withdrawLink,
  sumUpOwnItems,
  listOwnRecognitions,
  recogniseSomebody,
  takeRecognitionBack,
  listRecognitions,
  answerRecognition,
  listRecognitionsToDecide,
  openRecognition,
  decideRecognition,
} from '@rodnapamet/contracts';
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { createHash, randomUUID } from 'node:crypto';
import type { Rule, Target, Whose } from './crawler.ts';
import { HOME, PEOPLE } from './site.ts';

/** What stands in the address and in the body of a question. */
export interface Parts {
  readonly params?: Readonly<Record<string, string>>;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

export interface Fixture extends Target {
  readonly contract: Contract;
  /** Puts the owner ($1) into the state that the question is about. */
  readonly given: readonly string[];
  /** Hands it to whoever asks ($2), also to those who have no right to it. */
  readonly taken: readonly string[];
  readonly ask: (about: Whose, asker: Whose) => Parts;
}

type Ask<C extends Contract> = (about: Whose, asker: Whose) => Question<C>;

const target = <C extends Contract>(
  contract: C,
  how: Rule &
    Pick<Target, 'leaves' | 'refusedWith' | 'knownBy'> &
    Partial<Pick<Fixture, 'given' | 'taken'>>,
  ...[ask]: Partial<Question<C>> extends Question<C> ? [ask?: Ask<C>] : [ask: Ask<C>]
): Fixture => {
  const { given = [], taken = [], leaves, refusedWith, knownBy, ...rule } = how;
  const name = `${contract.method} ${contract.path}`;
  return {
    name,
    contract,
    rule,
    given,
    taken,
    leaves,
    refusedWith,
    knownBy,
    ask: (ask as Fixture['ask'] | undefined) ?? (() => ({})),
  };
};

/** The id of the row that was planted for them in this table. */
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

const row = ({ rows }: Whose, table: string): string => {
  const id = rows[table];
  if (id === undefined) throw new Error(`Nothing with an id is planted in ${table}`);
  return id;
};

/** A link from a letter to them, but not one that we have signed. */
const forgedLink = (id: string) =>
  Buffer.concat([Buffer.from(id.replaceAll('-', ''), 'hex'), Buffer.alloc(32)]).toString(
    'base64url',
  );

const PASSWORD = 'още един дълъг ред';
const REASON = 'So that the crawler can see the answer.';
const WRONG_CODE = '000000';
const DEVICE = 'Телефон';
/** The settlement of the planted corrections, which our stewards look after. */
const PLACE = HOME;
const STATE = `google.bg.${'a'.repeat(43)}`;
const NEWS = {
  purpose: 'news',
  textVersion: textToAsk('news', 'bg').version,
  language: 'bg',
} as const;
const PICTURE = { textVersion: textToAsk('photo', 'bg').version, language: 'bg' } as const;
const LENT = { textVersion: textToAsk('lent', 'bg').version, language: 'bg' } as const;
const SPOKEN = {
  ...({ purpose: 'recording', language: 'bg', named: null, heard: null } as const),
  textVersion: textToAsk('recording', 'bg').version,
} as const;
const newId = () => randomUUID();

const NO_OPEN_RECOVERY = ['DELETE FROM account_recovery WHERE member_id = $1'];
const APPROVED = [
  `UPDATE account_recovery SET opened_at = now() - interval '9 days', approved_check = 'seen',
     approved_at = now() - interval '8 days', approved_by = gen_random_uuid()
   WHERE member_id = $1`,
];
const IS_THEIRS = 'email = (SELECT email FROM member WHERE id = $1)';
const WAITS = `UPDATE data_request SET closed_at = NULL, closed_by = NULL, outcome = NULL, answer = NULL
  WHERE ${IS_THEIRS}`;
const HAS_DIED = `UPDATE data_request SET subject = 'deceased', person_name = 'Ана' WHERE ${IS_THEIRS}`;

const UNDECIDED = `UPDATE correction SET state = 'waiting', decided_at = NULL, decided_by = NULL,
  reason = NULL WHERE member_id = $1`;

const ASKED = `UPDATE steward_application SET state = 'waiting', decided_at = NULL,
  decided_by = NULL, reason = NULL, shown_as = 'Ана' WHERE member_id = $1`;
const MISSED = `UPDATE missing_place SET state = 'waiting', decided_at = NULL, decided_by = NULL,
  reason = NULL WHERE member_id = $1`;
const LOOKS_AFTER_PLACE = `UPDATE role_grant SET role = 'steward', settlement = '${PLACE}',
  shown_as = 'Ана' WHERE member_id = $1`;

/** Nobody gives the same consent twice, so the planted one is taken back. */
const NO_CONSENT = `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
  SELECT id, now(), 'account' FROM consent WHERE member_id = $1`;

/** The planted item, as it was before it was handed to our programs. */
const UNFINISHED = "UPDATE archive_item SET state = 'draft' WHERE member_id = $1";
/** The planted item is a recording. Some acts are only for what can be seen. */
const AS_PICTURE = "kind = 'photo', interview = NULL, story = NULL";
const PICTURED = `UPDATE archive_item SET ${AS_PICTURE} WHERE member_id = $1`;
/** With a sound in its file, and with what its contributor has written down of it: a name and their id. */
const HEARD = `UPDATE archive_file SET width = NULL, height = NULL, seconds = 60, wave = '\\x01',
    transcript = '0:01 ${PEOPLE.said} каза ' || member_id
  WHERE member_id = $1`;

/** With a sound of which a program may have written down the beginning. */
const soundHeard = (until: number | null) =>
  `UPDATE archive_file SET width = NULL, height = NULL, seconds = 60, wave = '\\x01',
     heard_until = ${until ?? 'NULL'} WHERE member_id = $1`;

/** Its file, before it was there. */
const EXPECTED = `UPDATE archive_file SET state = 'awaited', arrived_at = NULL, checked_at = NULL,
    width = NULL, height = NULL, checksum = NULL
  WHERE member_id = $1`;

/** Whoever asks has taken the planted item to review it. */
const TAKEN = `UPDATE item_review SET reviewer = $2, taken_at = now(), until = now() + interval '1 day'
  WHERE member_id = $1`;

/** What is written on the page says whose it is, or nobody could tell it from another one. */
const WRITTEN = `UPDATE text_version SET body = '0:01 Тя каза ' || archive_file.member_id FROM archive_file
  WHERE archive_file.id = text_version.file_id AND archive_file.member_id = $1`;

const LETTER = 'whoever asks gets the same answer, and the owner a letter or a message';
const CHOSEN = 'the id is random, and only the browser that asked for the code has it';
const TRIES = 'a wrong code is counted, so that nobody can try them all';

/** The planted item as everybody sees it, with the text that a program has read. */
const PUBLISHED = `UPDATE archive_item SET state = 'published', published_at = now(), ${AS_PICTURE}
  WHERE member_id = $1`;
const HIDDEN = `UPDATE archive_item SET state = 'hidden' WHERE member_id = $1`;
/** Everybody in the planted item may still live, and only its contributor says that they have died. */
const DOUBTFUL = `UPDATE person_mention SET born_in = 1950, declared = 'deceased' WHERE member_id = $1`;
/** Whoever has brought the picture says so too. */
const RECOGNISED = `UPDATE recognition SET agreed_at = sent_at WHERE member_id = $1`;
const TEXT_WAITS = `UPDATE text_correction SET state = 'waiting', decided_at = NULL, decided_by = NULL,
  reason = NULL WHERE member_id = $1`;
/** The planted version of the text holds their correction. */
const TEXT_IS_THEIRS = `UPDATE text_correction SET state = 'accepted', reason = NULL, became = 2
  WHERE member_id = $1`;
const PUBLIC_ID =
  'the id is random, and everybody can see the item from the moment it is published';

const NOT_OPENED = 'nobody has opened the planted link, so it is worth nothing yet';

/** One or more for each address of the API: what is asked, and who may get something for it. */
export const FIXTURES: readonly Fixture[] = [
  // What members see of themselves.
  target(getAccount, { shows: 'owner' }),
  target(getProfile, { shows: 'owner' }),
  target(listSessions, { shows: 'owner' }),
  target(listConsents, { shows: 'owner' }),
  target(listOwnCorrections, { shows: 'owner' }, () => ({ query: {} })),
  target(listOwnTextCorrections, { shows: 'owner', given: [PUBLISHED] }, () => ({ query: {} })),
  target(listOwnStewardships, { shows: 'owner' }),
  target(listNotifications, { shows: 'owner' }, () => ({ query: {} })),
  target(getNotificationWishes, {
    nobody: 'it only says when whoever asks wants to hear from us, which names nobody',
  }),
  target(listOwnMissingPlaces, { shows: 'owner' }),
  target(listOwnItems, { shows: 'owner' }, () => ({ query: {} })),
  target(sumUpOwnItems, {
    nobody: 'it only says how much whoever asks has brought',
  }),
  target(listTakedowns, { shows: 'owner', given: [HIDDEN] }),
  target(openOwnItem, { shows: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(copyAccount, { shows: 'owner' }, () => ({ body: { language: 'bg' } })),
  target(beginPasskey, { shows: 'owner' }),
  target(addAuthenticator, {
    shows: 'owner',
    given: ['DELETE FROM authenticator WHERE member_id = $1'],
  }),

  // What members do with their own account.
  target(endSession, { does: 'owner' }, (about) => ({ params: { id: row(about, 'session') } })),
  target(endOtherSessions, { does: 'owner' }),
  target(hideStewardName, { does: 'owner', given: [LOOKS_AFTER_PLACE] }, (about) => ({
    params: { id: row(about, 'role_grant') },
  })),
  target(stepDown, { does: 'owner', given: [LOOKS_AFTER_PLACE] }, (about) => ({
    params: { id: row(about, 'role_grant') },
  })),
  target(signOut, { does: 'owner' }),
  target(giveConsent, { does: 'owner', given: [NO_CONSENT] }, () => ({
    body: { id: newId(), ...NEWS },
  })),
  target(takeBackConsent, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'consent') },
  })),
  target(
    askForContactCode,
    { does: 'owner', leaves: { rowsIn: ['contact_code'], because: LETTER } },
    (about, { id }) => ({
      // The owner asks for a new address, and everybody else for the address of the owner.
      body: {
        id: newId(),
        kind: 'email',
        email: about.id === id ? `new.${about.email}` : about.email,
      },
    }),
  ),
  target(
    changeContact,
    { nobody: 'only the code from the letter changes something', refusedWith: 400 },
    (about) => ({ body: { id: row(about, 'contact_code'), code: WRONG_CODE } }),
  ),
  target(removeContact, { does: 'owner' }, () => ({ params: { kind: 'phone' } })),
  target(changePassword, { does: 'owner' }, () => ({ body: { password: PASSWORD } })),
  target(leave, { does: 'owner', given: ['DELETE FROM departure WHERE member_id = $1'] }, () => ({
    query: { items: 'stay' },
  })),
  target(stay, { does: 'owner' }),
  target(
    seeNotifications,
    { does: 'owner', given: ['UPDATE notification SET seen_at = NULL WHERE member_id = $1'] },
    (about) => ({ body: { last: row(about, 'notification') } }),
  ),
  target(setNotificationWishes, { does: 'owner' }, () => ({
    body: {
      wishes: [{ topic: 'items', channel: 'email', pace: 'never' }],
      quietHours: { timeZone: 'Europe/Sofia', from: 20, until: 9 },
    },
  })),
  // A telephone that changes hands goes with its token, so each of them has another one.
  target(registerPhone, { does: 'owner' }, (_about, { id }) => ({
    body: { platform: 'android', token: `token-of-${id}` },
  })),
  target(stopNotifications, { nobody: 'only our own link is good' }, (about) => ({
    query: { token: forgedLink(about.id) },
  })),
  target(
    fillInProfile,
    { does: 'owner', given: ['DELETE FROM profile WHERE member_id = $1'] },
    (_about, { name }) => ({ body: { name, bornOn: '1980-01-01' } }),
  ),
  target(changeName, { does: 'owner' }, (_about, { name }) => ({ body: { name: `${name} Б` } })),
  target(
    addPasskey,
    { nobody: 'only a device that we have asked can answer', refusedWith: 400 },
    () => ({
      body: { clientDataJSON: 'e30', authenticatorData: 'AAAA', publicKey: 'AAAA' },
    }),
  ),
  target(removePasskey, { does: 'owner' }, (about) => ({ params: { id: row(about, 'passkey') } })),
  target(beginItem, { nobody: 'answers with the number of a new draft of whoever asks' }, () => ({
    body: { kind: 'photo' },
  })),
  target(keepDraft, { does: 'owner', given: [UNFINISHED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: {
      ...{ kind: 'photo', title: 'Друго', description: null, dated: null, date: null },
      ...{ settlements: [], holder: null, institution: null, source: null, rights: null },
      ...{ rightsNote: null, language: null, showsLiving: null, mentions: [] },
    },
  })),
  target(sendItem, { does: 'owner', given: [UNFINISHED, PICTURED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(orderFiles, { does: 'owner', given: [UNFINISHED, PICTURED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: { files: [row(about, 'archive_file')] },
  })),
  target(agreeToPicture, { does: 'owner', given: [UNFINISHED, PICTURED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: { id: newId(), way: 'spoken', ...PICTURE },
  })),
  target(keepInterview, { does: 'owner', given: [UNFINISHED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: { form: 'talk', story: null, chapters: [], speakers: [], muted: [] },
  })),
  target(openTranscript, { shows: 'owner', given: [HEARD] }, (about) => ({
    params: { id: row(about, 'archive_item'), file: row(about, 'archive_file') },
  })),
  target(keepTranscript, { does: 'owner', given: [UNFINISHED, HEARD] }, (about) => ({
    params: { id: row(about, 'archive_item'), file: row(about, 'archive_file') },
    body: { text: '0:01 Тя каза друго.' },
  })),
  target(askToHear, { does: 'owner', given: [UNFINISHED, soundHeard(null)] }, (about) => ({
    params: { id: row(about, 'archive_item'), file: row(about, 'archive_file') },
  })),
  target(stopHearing, { does: 'owner', given: [UNFINISHED, soundHeard(0)] }, (about) => ({
    params: { id: row(about, 'archive_item'), file: row(about, 'archive_file') },
  })),
  target(agreeToRecording, { does: 'owner', given: [UNFINISHED] }, (about) => ({
    params: { id: row(about, 'archive_item'), speaker: row(about, 'speaker') },
    body: { id: newId(), way: 'signed', ...SPOKEN },
  })),
  target(addGiver, { nobody: 'answers with the code of a new consent of whoever asks' }, () => ({
    body: { id: newId(), way: 'spoken', ...LENT },
  })),
  target(takeItemBack, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(removeItem, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(shareItem, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(listLinks, { shows: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(withdrawLink, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item'), link: row(about, 'item_link') },
  })),
  target(
    listOwnRecognitions,
    { shows: 'owner', given: [PUBLISHED], knownBy: PUBLIC_ID },
    (about) => ({
      params: { id: row(about, 'archive_item') },
    }),
  ),
  // Whoever asks for the same words a second time hears only that they are kept.
  target(
    recogniseSomebody,
    { nobody: 'says only that it is kept', given: [PUBLISHED], knownBy: PUBLIC_ID },
    (about) => ({
      params: { id: row(about, 'archive_item') },
      body: {
        ...{ id: row(about, 'recognition'), name: 'Никой Никойов', bornIn: null, diedIn: null },
        ...{ x: 1, y: 1, knownFrom: 'told' },
      },
    }),
  ),
  target(takeRecognitionBack, { does: 'owner' }, (about) => ({
    params: { id: row(about, 'archive_item'), recognition: row(about, 'recognition') },
  })),
  // In the planted picture its contributor has recognised somebody, so it also waits for their own word.
  target(listRecognitions, { shows: 'owner', given: [PUBLISHED] }, () => ({ query: {} })),
  target(answerRecognition, { does: 'owner', given: [PUBLISHED] }, (about) => ({
    params: { id: row(about, 'recognition') },
    body: { isRight: false },
  })),
  target(
    openLink,
    { nobody: 'only whoever was given its address opens it, and it stands in no answer' },
    () => ({ body: { token: 'a'.repeat(43) } }),
  ),
  target(lookThrough, { nobody: NOT_OPENED }, (about) => ({
    params: { link: row(about, 'item_link') },
  })),
  target(showSharedPage, { nobody: NOT_OPENED }, (about) => ({
    params: { link: row(about, 'item_link'), number: '1', name: 'small' },
  })),
  target(playSharedPart, { nobody: NOT_OPENED, given: [HEARD] }, (about) => ({
    params: { link: row(about, 'item_link'), number: '1' },
  })),
  target(
    visitItem,
    {
      nobody: 'it answers the same whatever there is',
      given: [PUBLISHED],
      leaves: { rowsIn: ['item_views'], because: 'Only how many have looked is counted.' },
    },
    (about) => ({ params: { id: row(about, 'archive_item') } }),
  ),
  // The very same file as the planted one, so nothing is asked of a storage, which there is not.
  target(announceFile, { does: 'owner', given: [UNFINISHED, PICTURED] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: { type: 'image/jpeg', size: 4_000_000, fingerprint: digest('a photograph') },
  })),
  target(askForAddresses, { does: 'owner', given: [UNFINISHED, EXPECTED] }, (about) => ({
    params: { id: row(about, 'archive_file') },
    body: { parts: [1] },
  })),
  target(
    fileHasArrived,
    {
      nobody: 'the planted file is already there, so there is nothing to change',
      knownBy: 'the id is random, and only the page that announced the file has it',
    },
    (about) => ({ params: { id: row(about, 'archive_file') } }),
  ),
  target(
    showFile,
    {
      nobody: 'it leads to the storage, which is not there, and says nothing else about the file',
      knownBy:
        'the id is random, and only who has sent the file can know it before it is published',
    },
    (about) => ({ params: { id: row(about, 'archive_file'), name: 'small' }, query: {} }),
  ),
  target(
    showPage,
    {
      nobody:
        'it leads to the storage, which is not there, and says nothing else about the picture',
      knownBy: PUBLIC_ID,
    },
    (about) => ({ params: { id: row(about, 'archive_item'), number: '1', name: 'small' } }),
  ),
  target(
    playPart,
    {
      nobody:
        'it leads to the storage, which is not there, and says nothing else about the recording',
      knownBy: PUBLIC_ID,
    },
    (about) => ({ params: { id: row(about, 'archive_item'), number: '1' } }),
  ),
  target(
    openManifest,
    { nobody: 'what the page of the item shows to everybody', knownBy: PUBLIC_ID },
    (about) => ({ params: { id: row(about, 'archive_item') } }),
  ),
  target(
    searchPages,
    { nobody: 'it only looks into an item that everybody can see', knownBy: PUBLIC_ID },
    (about) => ({ params: { id: row(about, 'archive_item') }, query: { typed: 'а' } }),
  ),
  // The planted item waits for a review, and its words stand in the search already.
  target(searchArchive, { nobody: 'it only finds what everybody can see' }, () => ({
    query: { typed: 'house' },
  })),
  target(searchArchive, { nobody: 'it only lists what everybody can see' }, () => ({ query: {} })),
  target(meetRecording, { nobody: 'it only leads to what everybody can hear' }),
  target(totalsOfArchive, { nobody: 'it only counts what everybody can see' }),
  target(
    readPage,
    {
      nobody: 'it only answers for an item that everybody can see',
      knownBy: PUBLIC_ID,
    },
    (about) => ({ params: { id: row(about, 'archive_item'), number: '1' } }),
  ),
  target(
    openText,
    { nobody: 'what everybody can read', given: [PUBLISHED], knownBy: PUBLIC_ID },
    (about) => ({ params: { id: row(about, 'archive_item'), number: '1' } }),
  ),
  // There never was such a version. Otherwise the text would be another one for whoever asks next.
  target(
    correctText,
    { nobody: 'says only whether it waits', given: [PUBLISHED], knownBy: PUBLIC_ID },
    (about) => ({
      params: { id: row(about, 'archive_item'), number: '1' },
      body: { version: 99, text: REASON, isWhole: false },
    }),
  ),
  target(removeFile, { does: 'owner', given: [UNFINISHED] }, (about) => ({
    params: { id: row(about, 'archive_file') },
  })),
  target(
    confirmAuthenticator,
    { nobody: 'only the code of the app confirms it', refusedWith: 400 },
    () => ({ body: { code: WRONG_CODE } }),
  ),
  target(removeAuthenticator, { does: 'owner' }),
  target(renewRecoveryCodes, { does: 'owner' }),

  // What our team sees and does.
  target(findMember, { shows: 'see_member' }, ({ phone }) => ({ body: { by: 'phone', phone } })),
  target(openMember, { shows: 'see_member' }, ({ id }) => ({
    params: { id },
    body: { purpose: 'help', reason: REASON },
  })),
  target(correctAge, { does: 'correct_age' }, ({ id }) => ({
    params: { id },
    body: { bornOn: '1980-01-01', reason: REASON },
  })),
  target(giveSpace, { does: 'give_space' }, ({ id }) => ({
    params: { id },
    body: { gigabytes: 300, days: null, reason: REASON },
  })),
  target(suspendMember, { does: 'suspend_member' }, ({ id }) => ({
    params: { id },
    body: { ground: 'rules', cause: 'team', explanation: REASON, days: null },
  })),
  target(
    liftSuspension,
    {
      does: 'suspend_member',
      given: ['UPDATE suspension SET ended_at = NULL, ended_by = NULL WHERE member_id = $1'],
    },
    ({ id }) => ({ params: { id } }),
  ),
  target(giveRole, { does: 'appoint' }, ({ id }) => ({ params: { id, role: 'moderator' } })),
  target(takeRole, { does: 'appoint' }, ({ id }) => ({ params: { id, role: 'trusted' } })),
  target(
    listActs,
    {
      shows: 'see_audit',
      given: [
        `INSERT INTO audit_log (id, member_id, action, subject_type, subject_id)
         VALUES (gen_random_uuid(), gen_random_uuid(), 'test', 'member', $1)`,
      ],
    },
    () => ({ query: {} }),
  ),
  target(findConsents, { shows: 'see_consent' }, ({ id }) => ({
    body: { by: 'id', id, reason: REASON },
  })),
  target(
    findConsents,
    {
      shows: 'see_consent',
      given: [
        `UPDATE consent SET purpose = 'photo',
           thing_id = (SELECT id FROM archive_item WHERE member_id = $1) WHERE member_id = $1`,
      ],
    },
    (about) => ({ body: { by: 'item', item: row(about, 'archive_item'), reason: REASON } }),
  ),
  target(takeBackForCaller, { does: 'see_consent' }, (about) => ({
    params: { id: row(about, 'consent') },
  })),
  target(listCorrections, { shows: 'decide_correction', given: [UNDECIDED] }, () => ({
    query: {},
  })),
  target(listReviews, { shows: 'review_item' }, () => ({ query: {} })),
  target(listReviews, { shows: 'review_item', given: [HIDDEN] }, () => ({
    query: { which: 'hidden' },
  })),
  target(
    takeReview,
    { does: 'review_item', given: ['DELETE FROM item_review WHERE member_id = $1'] },
    (about) => ({ params: { id: row(about, 'archive_item') } }),
  ),
  target(giveBackReview, { does: 'review_item', taken: [TAKEN] }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(openReview, { shows: 'review_item', taken: [TAKEN] }, (about) => ({
    params: { id: row(about, 'archive_item') },
  })),
  target(
    showReviewedFile,
    {
      nobody: 'it leads to the storage, which is not there, and says nothing else about the file',
      ...{ given: [PICTURED], taken: [TAKEN] },
      knownBy: 'the id is random, and only whoever has taken the item learns it',
    },
    (about) => ({
      params: {
        ...{ id: row(about, 'archive_item'), file: row(about, 'archive_file') },
        name: 'medium',
      },
      query: {},
    }),
  ),
  target(
    readReviewedPage,
    { shows: 'review_item', given: [HEARD, WRITTEN], taken: [TAKEN] },
    (about) => ({
      params: {
        ...{ id: row(about, 'archive_item'), file: row(about, 'archive_file') },
        page: '1',
      },
    }),
  ),
  target(coverInReview, { does: 'review_item', taken: [TAKEN] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: {
      hidden: [{ file: row(about, 'archive_file'), places: [{ x: 500, y: 500, radius: 50 }] }],
      ...{ muted: [], reason: 'living_person' },
    },
  })),
  target(decideReview, { does: 'review_item', taken: [TAKEN] }, (about) => ({
    params: { id: row(about, 'archive_item') },
    body: { decision: 'send_back', reasons: ['facts_unclear'], words: null },
  })),
  target(listDeaths, { shows: 'review_item', given: [PUBLISHED, DOUBTFUL] }, () => ({ query: {} })),
  target(openDeath, { shows: 'review_item', given: [DOUBTFUL] }, (about) => ({
    params: { id: row(about, 'person_mention') },
  })),
  target(confirmDeath, { does: 'review_item', given: [DOUBTFUL] }, (about) => ({
    params: { id: row(about, 'person_mention') },
    body: { knownFrom: 'known' },
  })),
  target(
    listRecognitionsToDecide,
    { shows: 'review_item', given: [PUBLISHED, RECOGNISED] },
    () => ({ query: {} }),
  ),
  target(openRecognition, { shows: 'review_item', given: [PUBLISHED, RECOGNISED] }, (about) => ({
    params: { id: row(about, 'recognition') },
  })),
  target(decideRecognition, { does: 'review_item', given: [PUBLISHED, RECOGNISED] }, (about) => ({
    params: { id: row(about, 'recognition') },
    body: { isConfirmed: false },
  })),
  target(listReports, { shows: 'review_item' }, () => ({ query: {} })),
  target(openReport, { shows: 'review_item' }, (about) => ({
    params: { id: row(about, 'report') },
  })),
  target(answerReport, { does: 'review_item' }, (about) => ({
    params: { id: row(about, 'report') },
    body: { outcome: 'not_shown', answer: REASON },
  })),
  target(sealItem, { does: 'review_item' }, (about) => ({
    body: { item: row(about, 'archive_item'), explanation: REASON, isSure: true },
  })),
  target(takeDownItem, { does: 'review_item' }, (about) => ({
    body: {
      ...{ item: row(about, 'archive_item'), ground: 'rules', cause: 'team' },
      explanation: REASON,
    },
  })),
  target(decideCorrection, { does: 'decide_correction', given: [UNDECIDED] }, (about) => ({
    params: { id: row(about, 'correction') },
    body: { decision: 'decline', reason: REASON },
  })),
  target(
    listTextCorrections,
    { shows: 'decide_correction', given: [PUBLISHED, TEXT_WAITS] },
    () => ({ query: {} }),
  ),
  target(
    decideTextCorrection,
    { does: 'decide_correction', given: [PUBLISHED, TEXT_WAITS] },
    (about) => ({
      params: { id: row(about, 'text_correction') },
      body: { decision: 'decline', reason: REASON },
    }),
  ),
  target(
    listTextVersions,
    { shows: 'see_member', given: [PUBLISHED, TEXT_IS_THEIRS], knownBy: PUBLIC_ID },
    (about) => ({ params: { id: row(about, 'archive_item'), number: '1' }, query: {} }),
  ),
  // The text has changed since they saw it, as above.
  target(
    restoreText,
    { nobody: 'changes the text of an item', given: [PUBLISHED], knownBy: PUBLIC_ID },
    (about) => ({
      params: { id: row(about, 'archive_item'), number: '1' },
      body: { number: 1, version: 99 },
    }),
  ),
  target(listMissingPlaces, { shows: 'add_place', given: [MISSED] }, () => ({ query: {} })),
  target(decideMissingPlace, { does: 'add_place', given: [MISSED] }, (about) => ({
    params: { id: row(about, 'missing_place') },
    body: { decision: 'accept' },
  })),
  target(listStewardApplications, { shows: 'appoint_steward', given: [ASKED] }, () => ({
    query: {},
  })),
  target(decideStewardApplication, { does: 'appoint_steward', given: [ASKED] }, (about) => ({
    params: { id: row(about, 'steward_application') },
    body: { decision: 'accept' },
  })),
  target(dismissSteward, { does: 'appoint_steward', given: [LOOKS_AFTER_PLACE] }, ({ id }) => ({
    params: { id, settlement: PLACE },
  })),
  target(listRecoveries, { shows: 'recover_account' }, () => ({ query: {} })),
  target(openRecovery, { does: 'recover_account', given: NO_OPEN_RECOVERY }, ({ id, email }) => ({
    params: { id },
    body: { by: 'email', email: `lost.${email}`, check: 'seen' },
  })),
  target(approveRecovery, { does: 'recover_account' }, (about) => ({
    params: { id: row(about, 'account_recovery') },
    body: { check: 'seen', knowsObjection: false },
  })),
  target(finishRecovery, { does: 'recover_account', given: APPROVED }, (about) => ({
    params: { id: row(about, 'account_recovery') },
  })),
  target(dropRecovery, { does: 'recover_account' }, (about) => ({
    params: { id: row(about, 'account_recovery') },
  })),
  target(listDataRequests, { shows: 'answer_request', given: [WAITS] }, () => ({ query: {} })),
  target(openDataRequest, { shows: 'answer_request' }, (about) => ({
    params: { id: row(about, 'data_request') },
  })),
  target(extendDataRequest, { does: 'answer_request', given: [WAITS] }, (about) => ({
    params: { id: row(about, 'data_request') },
    body: { because: REASON },
  })),
  target(answerDataRequest, { does: 'answer_request', given: [WAITS] }, (about) => ({
    params: { id: row(about, 'data_request') },
    body: { outcome: 'done', text: REASON },
  })),
  target(
    reportDeath,
    {
      does: 'answer_request',
      given: [WAITS, HAS_DIED, 'DELETE FROM departure WHERE member_id = $1'],
    },
    (about) => ({ params: { id: row(about, 'data_request') }, body: { member: about.id } }),
  ),
  target(
    copyForHeirs,
    {
      shows: 'answer_request',
      given: [
        ...NO_OPEN_RECOVERY,
        WAITS,
        HAS_DIED,
        `UPDATE departure SET due_at = now() - interval '1 minute',
           request_id = (SELECT id FROM data_request WHERE ${IS_THEIRS})
         WHERE member_id = $1`,
      ],
    },
    (about) => ({ params: { id: row(about, 'data_request') }, body: { member: about.id } }),
  ),

  // What anybody may ask without an account. It must not tell who has one.
  target(
    listPlacePoints,
    { nobody: 'the map of all places, which says nothing about people' },
    () => ({ query: { language: 'bg' } }),
  ),
  target(listFigures, { nobody: 'how often something happened, and not to whom' }),
  target(searchPlaces, { nobody: 'the names of places, which say nothing about people' }, () => ({
    query: { typed: 'Трявна' },
  })),
  target(
    openPlacePage,
    { nobody: 'what the page of a place says, which everybody can read' },
    () => ({ params: { settlement: PLACE } }),
  ),
  target(suggestCorrection, { nobody: 'says only that it has come' }, () => ({
    params: { settlement: PLACE },
    body: {
      version: 2,
      facts: { ours: null, point: null, names: [], history: { text: REASON, source: REASON } },
      source: REASON,
    },
  })),
  target(tellOfMissingPlace, { nobody: 'says only that it has come' }, () => ({
    body: {
      ...{ name: 'Долна махала', kind: 'quarter', status: 'abandoned', near: PLACE },
      ...{ point: null, history: null, source: REASON },
    },
  })),
  target(applyForStewardship, { nobody: 'says only that it has come' }, () => ({
    params: { settlement: PLACE },
    body: { why: REASON, shownAs: null },
  })),
  target(listVersions, { nobody: 'a version does not say who has written it' }, () => ({
    params: { settlement: PLACE },
    query: {},
  })),
  // The page has changed since they saw it. Otherwise only the first who may would get it done.
  target(restoreVersion, { nobody: 'changes the page of a place' }, () => ({
    params: { settlement: PLACE },
    body: { number: 1, version: 1 },
  })),
  target(getHealth, { nobody: 'says only that the site works' }),
  target(getReadiness, { nobody: 'says only what the site can reach' }),
  target(sendContactMessage, { nobody: 'takes a letter to us' }, (_about, { name, email }) => ({
    body: { id: newId(), name, email, text: REASON, language: 'bg' },
  })),
  target(
    signUp,
    { nobody: 'the rest is in the letter', leaves: { rowsIn: ['address_proof'], because: LETTER } },
    ({ email }) => ({ body: { id: newId(), email, password: PASSWORD, language: 'bg' } }),
  ),
  target(confirmSignUp, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'address_proof')), password: PASSWORD },
  })),
  target(
    askForNewPassword,
    { nobody: 'the rest is in the letter', leaves: { rowsIn: ['address_proof'], because: LETTER } },
    ({ email }) => ({ body: { id: newId(), email, language: 'bg' } }),
  ),
  target(setNewPassword, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'address_proof')), password: PASSWORD },
  })),
  target(objectToRecovery, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'account_recovery')) },
  })),
  target(signIn, { nobody: 'the password is wrong' }, ({ email }) => ({
    body: { email, password: PASSWORD },
  })),
  target(signInWithApp, { nobody: 'the password is wrong' }, ({ email }) => ({
    body: { email, password: PASSWORD, device: DEVICE },
  })),
  target(
    askForCode,
    { nobody: 'the code is in the message', leaves: { rowsIn: ['phone_code'], because: LETTER } },
    ({ phone }) => ({ body: { id: newId(), phone, language: 'bg' } }),
  ),
  target(
    signInWithCode,
    {
      nobody: 'the code is wrong',
      leaves: { rowsIn: ['phone_code'], because: TRIES },
      refusedWith: 400,
      knownBy: CHOSEN,
    },
    (about) => ({ body: { id: row(about, 'phone_code'), code: WRONG_CODE } }),
  ),
  target(
    signInWithCodeInApp,
    {
      nobody: 'the code is wrong',
      leaves: { rowsIn: ['phone_code'], because: TRIES },
      refusedWith: 400,
      knownBy: CHOSEN,
    },
    (about) => ({ body: { id: row(about, 'phone_code'), code: WRONG_CODE, device: DEVICE } }),
  ),
  target(
    finishSignIn,
    {
      nobody: 'the code is wrong',
      leaves: { rowsIn: ['half_session', 'account_notice'], because: TRIES },
      refusedWith: 400,
      knownBy: CHOSEN,
    },
    (about) => ({ body: { id: row(about, 'half_session'), code: WRONG_CODE } }),
  ),
  target(
    finishSignInInApp,
    {
      nobody: 'the code is wrong',
      leaves: { rowsIn: ['half_session', 'account_notice'], because: TRIES },
      refusedWith: 400,
      knownBy: CHOSEN,
    },
    (about) => ({ body: { id: row(about, 'half_session'), code: WRONG_CODE, device: DEVICE } }),
  ),
  target(goToProvider, { nobody: 'leads to Google or Apple' }, () => ({
    body: { provider: 'google', language: 'bg' },
  })),
  target(
    returnFromProvider,
    { nobody: 'only whoever has left from here comes back', refusedWith: 400 },
    () => ({
      body: { code: 'nobody', state: STATE },
    }),
  ),
  target(signInWithProvider, { nobody: 'nobody was at Google with this' }, () => ({
    body: { code: 'nobody', state: STATE },
  })),
  target(
    signInWithMailedCode,
    {
      nobody: 'the code is wrong',
      leaves: { rowsIn: ['identity_code'], because: TRIES },
      refusedWith: 400,
      knownBy: CHOSEN,
    },
    (about) => ({ body: { id: row(about, 'identity_code'), code: WRONG_CODE } }),
  ),
  target(askPasskey, { nobody: 'is the same question for everybody' }),
  target(signInWithPasskey, { nobody: 'no device has answered' }, () => ({
    body: { id: 'AAAA', clientDataJSON: 'e30', authenticatorData: 'AAAA', signature: 'AAAA' },
  })),
  target(
    askForNews,
    {
      nobody: 'the rest is in the letter',
      leaves: { rowsIn: ['address_proof', 'news_reader'], because: LETTER },
    },
    ({ email }) => ({ body: { id: newId(), email, language: 'bg' } }),
  ),
  target(joinNews, { nobody: 'only our own link is good' }, (about) => ({
    body: {
      token: forgedLink(row(about, 'address_proof')),
      textVersion: NEWS.textVersion,
      language: 'bg',
    },
  })),
  target(openSlip, { nobody: 'the code is on the slip' }, () => ({
    body: { code: '000000000000' },
  })),
  target(takeBackWithSlip, { nobody: 'the code is on the slip' }, (about) => ({
    body: { code: '000000000000', consent: row(about, 'consent') },
  })),
  target(
    sendDataRequest,
    {
      nobody: 'we answer by letter, and only after the address is confirmed',
      leaves: { rowsIn: ['data_request'], because: LETTER },
    },
    ({ email, name }) => ({
      body: {
        id: newId(),
        name,
        email,
        language: 'bg',
        subject: 'self',
        wish: 'copy',
        details: REASON,
      },
    }),
  ),
  target(confirmDataRequest, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'data_request')) },
  })),
  target(
    sendReport,
    {
      nobody: 'we only say that we have got it, and the letter to the contributor names nobody',
      given: [PUBLISHED],
      leaves: { rowsIn: ['report'], because: 'anybody may say that something is wrong' },
      knownBy: PUBLIC_ID,
    },
    (about) => ({
      body: {
        id: newId(),
        item: row(about, 'archive_item'),
        kind: 'mistake',
        explanation: REASON,
        language: 'bg',
        isTrue: true,
      },
    }),
  ),
  target(openReceipt, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'report')) },
  })),
  target(objectToAnswer, { nobody: 'only our own link is good' }, (about) => ({
    body: { token: forgedLink(row(about, 'report')), objection: REASON },
  })),
];
