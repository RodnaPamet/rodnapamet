import { expect, test as plain, type Page } from '@playwright/test';
import type {
  ArchiveFound,
  MissingPlaces,
  NotificationsPage,
  NotificationWishes,
  OpenedPlacePage,
  OpenedText,
  OwnCorrections,
  OwnItemPage,
  OwnItemsInSum,
  OwnItemsPage,
  OwnMissingPlaces,
  OwnStewardships,
  PlaceVersions,
  Receipt,
  LinksPage,
  ReviewQueue,
  SharedItemPage,
  Deaths,
  Recognitions,
  RecognitionsToDecide,
  Figures,
  ListedReports,
  StewardApplications,
  TextVersions,
  WaitingCorrections,
  WaitingTextCorrections,
} from '@rodnapamet/contracts';
import { EXAMPLES } from '@rodnapamet/db/testing/examples';
import { MEDIA } from '../src/media.ts';

const YEARS: Figures['years'] = [
  { year: 2028, figures: { 'report.alive': 12, 'answer.corrected': 31, 'answered.week': 58 } },
  { year: 2027, figures: { 'report.alive': 4 } },
];

export const REPORT: Receipt = {
  ...{ number: '3F2A-91BC', sentAt: '2026-12-20T09:30:00.000Z', kind: 'mistake' as const },
  isHidden: false,
  answers: [
    {
      ...{ answeredAt: '2026-12-21T09:30:00.000Z', outcome: 'unfounded' as const },
      text: 'Мястото е вярно.\n\nСнимката е правена пред старата мелница, която днес я няма.',
    },
  ],
  ...{ objection: null, canObjectUntil: '2027-06-21' },
};

/** Opens a page as a letter does. No server here knows this link, but the page can not tell. */
const LINK = `#${'a'.repeat(64)}`;
/** With this number whoever has opened a private link comes back to it. */
const SHARED_LINK = '018f0000-0000-7000-8000-000000000501';
/** The same for whoever comes back from Google. */
const VISIT = `#code=1&state=google.bg.${'a'.repeat(43)}`;

/** Ковачевица. All that the archive holds in these tests is about it. */
export const VILLAGE = '2332';

/** One page of each type. A page type that is new gets its approved pictures and its budget with it. */
export const PAGES = {
  home: { bg: '/', en: '/en' },
  creed: { bg: '/veruyu', en: '/en/creed' },
  contact: { bg: '/pishi-ni', en: '/en/write-to-us' },
  supporters: { bg: '/saratnitsi', en: '/en/companions' },
  places: { bg: '/mesta', en: '/en/places' },
  'archive-search': { bg: '/arhiv', en: '/en/archive' },
  /** The same page as a member sees it. */
  'archive-found': { bg: '/arhiv?typed=изгрев', en: '/en/archive?typed=sunrise' },
  privacy: { bg: '/lichni-danni', en: '/en/privacy' },
  'profile-data': { bg: '/lichni-danni/profil', en: '/en/privacy/profile' },
  'contribution-data': { bg: '/lichni-danni/prinos', en: '/en/privacy/contributions' },
  correction: { bg: '/popravka#1847', en: '/en/correction#1847' },
  corrections: { bg: '/popravki#1847', en: '/en/corrections#1847' },
  text: {
    bg: `/popravka/tekst#${EXAMPLES.book}/1`,
    en: `/en/correction/text#${EXAMPLES.book}/1`,
  },
  stewardship: { bg: '/pazitel#1847', en: '/en/steward#1847' },
  contribute: { bg: '/prinos', en: '/en/contribute' },
  tell: {
    bg: '/prinos/zapis#018f0000-0000-7000-8000-000000000402',
    en: '/en/contribute/item#018f0000-0000-7000-8000-000000000402',
  },
  interview: {
    bg: '/prinos/interviu#018f0000-0000-7000-8000-000000000403',
    en: '/en/contribute/interview#018f0000-0000-7000-8000-000000000403',
  },
  'missing-place': { bg: '/lipsva-myasto', en: '/en/missing-place' },
  'data-request': { bg: '/lichni-danni/iskane', en: '/en/privacy/request' },
  phone: { bg: '/vhod-s-telefon', en: '/en/sign-in-by-phone' },
  reminder: { bg: '/zabravena-tayna-duma', en: '/en/forgotten-password' },
  confirm: { bg: `/potvardi-adresa${LINK}`, en: `/en/confirm-address${LINK}` },
  'new-password': { bg: `/nova-tayna-duma${LINK}`, en: `/en/new-password${LINK}` },
  stop: { bg: `/spri-promyanata${LINK}`, en: `/en/stop-change${LINK}` },
  'stop-letters': { bg: `/spri-izvestiyata${LINK}`, en: `/en/stop-notifications${LINK}` },
  'confirm-news': { bg: `/potvardi-novini${LINK}`, en: `/en/confirm-news${LINK}` },
  'confirm-request': { bg: `/potvardi-iskane${LINK}`, en: `/en/confirm-request${LINK}` },
  care: { bg: '/kak-pazim-arhiva', en: '/en/how-we-look-after-the-archive' },
  receipt: { bg: `/signal${LINK}`, en: `/en/report${LINK}` },
  slip: { bg: '/ottegli-saglasie', en: '/en/withdraw-consent' },
  arrival: { bg: `/vhod-s-profil${VISIT}`, en: `/en/sign-in-with-profile${VISIT}` },
  profile: { bg: '/moyat-profil', en: '/en/my-profile' },
  ways: { bg: '/moyat-profil/vhod', en: '/en/my-profile/sign-in' },
  passkeys: { bg: '/moyat-profil/klyuchove', en: '/en/my-profile/passkeys' },
  consents: { bg: '/moyat-profil/saglasiya', en: '/en/my-profile/consents' },
  'own-items': { bg: '/moyat-profil/zapisi', en: '/en/my-profile/items' },
  'shared-item': { bg: `/spodeleno?link=${SHARED_LINK}`, en: `/en/shared?link=${SHARED_LINK}` },
  notifications: { bg: '/moyat-profil/izvestiya', en: '/en/my-profile/notifications' },
  'own-data': { bg: '/moyat-profil/danni', en: '/en/my-profile/my-data' },
  team: { bg: '/ekip', en: '/en/team' },
  record: { bg: '/ekip/zapis', en: '/en/team/record' },
  review: { bg: '/ekip/pregled', en: '/en/team/review' },
  reports: { bg: '/ekip/signali', en: '/en/team/reports' },
  deaths: { bg: '/ekip/pochinali', en: '/en/team/deaths' },
  requests: { bg: '/ekip/iskaniya', en: '/en/team/requests' },
  recoveries: { bg: '/ekip/izgubeni-profili', en: '/en/team/lost-accounts' },
  callers: { bg: '/ekip/saglasiya', en: '/en/team/consents' },
  applications: { bg: '/ekip/paziteli', en: '/en/team/stewards' },
  'missing-places': { bg: '/ekip/lipsvashti-mesta', en: '/en/team/missing-places' },
  region: { bg: '/oblast/gabrovo', en: '/en/region/gabrovo' },
  land: { bg: '/zemya/makedoniya', en: '/en/land/makedoniya' },
  municipality: { bg: '/oblast/gabrovo/gabrovo', en: '/en/region/gabrovo/gabrovo' },
  // One of which nobody knows an older name, and one with many.
  settlement: { bg: '/selo/kovachevitsa-2332', en: '/en/village/kovachevitsa-2332' },
  town: { bg: '/grad/pomorie-3667', en: '/en/town/pomorie-3667' },
  photo: { bg: `/arhiv/${EXAMPLES.photo}`, en: `/en/archive/${EXAMPLES.photo}` },
  book: { bg: `/arhiv/${EXAMPLES.book}`, en: `/en/archive/${EXAMPLES.book}` },
  talk: { bg: `/arhiv/${EXAMPLES.talk}`, en: `/en/archive/${EXAMPLES.talk}` },
  'not-found': { bg: '/nyama-takava-stranitsa', en: '/en/no-such-page' },
} as const;

export type PageType = keyof typeof PAGES;
export const PAGE_TYPES = Object.keys(PAGES) as PageType[];

/** The samples for new sections. Only a test site shows them, so they have no budget. */
export const SAMPLES = {
  patterns: { bg: '/obraztsi', en: '/en/patterns' },
  village: { bg: '/obraztsi/selo', en: '/en/patterns/village' },
  'empty-village': { bg: '/obraztsi/prazno-selo', en: '/en/patterns/empty-village' },
  archive: { bg: '/obraztsi/arhiv', en: '/en/patterns/archive' },
  tree: { bg: '/obraztsi/darvo', en: '/en/patterns/tree' },
} as const;

const PICTURES = [MEDIA.house, MEDIA.letters.wide, MEDIA.letters.tall];

/** Where somebody is signed in who opens their profile. The database knows nobody. */
export const DEVICES = [
  { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b', device: 'Firefox, Windows', isCurrent: true },
  { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6c', device: 'Safari, iPhone', isCurrent: false },
].map((device) => ({
  ...device,
  kind: 'web',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: '2026-12-20T10:00:00.000Z',
}));

/** With what they sign in, a moment after they have done so. */
export const ACCOUNT = {
  email: 'rada@example.com',
  phone: null,
  hasPassword: true,
  secondStep: null,
  passkeys: [],
  canChangeUntil: '2026-12-22T07:10:00.000Z',
  leavesAt: null,
  itemsStay: false,
  itemsThatMayStay: 0,
};

/** What they want to hear of, somebody who has our app too. */
const NOTIFICATION_WISHES: NotificationWishes = {
  wishes: [
    { topic: 'items', channel: 'email', pace: 'daily' },
    { topic: 'suggestions', channel: 'email', pace: 'never' },
    { topic: 'items', channel: 'push', pace: 'at_once' },
    { topic: 'suggestions', channel: 'push', pace: 'daily' },
  ],
  quietHours: { timeZone: 'Europe/Sofia', from: 21, until: 8 },
  ...{ hasEmail: true, phones: 1 },
};

const NEWS: NotificationsPage['notifications'] = [
  {
    ...{ id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b03', kind: 'item_published', topic: 'items' },
    ...{ at: '2026-12-20T10:00:00.000Z', isNew: true, settlement: null },
    item: {
      ...{ id: EXAMPLES.photo, title: 'Жътва край Ковачевица', kind: 'photo' },
      ...{ isPublished: true, isOwn: true },
    },
  },
  {
    ...{ id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b02', kind: 'place_declined' },
    ...{ topic: 'suggestions', at: '2026-12-18T10:00:00.000Z', isNew: false, item: null },
    settlement: { id: '1847', name: 'Бачково' },
  },
];

/** What they have agreed to: our news, and that one recording is published. */
export const CONSENTS = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6e',
    purpose: 'news',
    text: 'Навърших 14 години и искам новини на този имейл.',
    language: 'bg',
    way: 'tap',
    givenAt: '2026-05-24T10:00:00.000Z',
    item: null,
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6f',
    purpose: 'recording',
    text: 'My recording may be published.',
    language: 'en',
    way: 'spoken',
    givenAt: '2026-12-20T10:00:00.000Z',
    item: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a90', title: 'Разговор при чешмата' },
  },
];

/** Who has asked about their data: somebody for whom we have time, and a family that has waited too long. */
export const REPORTS: ListedReports['reports'] = [
  {
    ...{ id: '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b25', number: '3F2A-91BC', kind: 'alive' as const },
    ...{ sentAt: '2026-12-19T08:10:00.000Z', waitsSince: '2026-12-19T08:10:00.000Z' },
    ...{ isObjectedTo: false, outcome: null },
    item: { ...{ id: EXAMPLES.talk, kind: 'audio' }, title: 'Как се вари сапун', isShown: false },
  },
  {
    ...{
      id: '7c04d2e1-5b6d-4e8f-9a0b-1c2d3e4f5b26',
      number: '7C04-D2E1',
      kind: 'mistake' as const,
    },
    ...{ sentAt: '2026-12-01T17:45:00.000Z', waitsSince: '2026-12-20T17:45:00.000Z' },
    ...{ isObjectedTo: true, outcome: 'unfounded' as const },
    item: { ...{ id: EXAMPLES.photo, kind: 'photo' }, title: 'Жътва край реката', isShown: true },
  },
];
export /** Whom a member has recognised in a picture that somebody else has brought. */
const RECOGNISED: Recognitions['recognitions'] = [
  {
    ...{ id: '5d1e7a90-5b6d-4e8f-9a0b-1c2d3e4f5b37', name: 'Стоян Иванов Колев' },
    ...{ bornIn: 1898, diedIn: 1971, x: 420, y: 380, knownFrom: 'relative' },
    item: { ...{ id: EXAMPLES.photo, kind: 'photo' }, title: 'Жътва край реката' },
  },
];

/** The same with our team, once whoever has brought the picture has said yes. */
const TO_DECIDE: RecognitionsToDecide['recognitions'] = RECOGNISED.map((one) => ({
  ...one,
  isAgreed: true,
}));

const DEATHS: Deaths['deaths'] = [
  {
    ...{ id: '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b35', role: 'shown' },
    item: { ...{ id: EXAMPLES.photo, kind: 'photo' }, title: 'Жътва край реката' },
  },
  {
    ...{ id: '7c04d2e1-5b6d-4e8f-9a0b-1c2d3e4f5b36', role: 'speaks' },
    item: { ...{ id: EXAMPLES.talk, kind: 'audio' }, title: null },
  },
];
export const REQUESTS = [
  {
    id: '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b05',
    number: '3F2A-91BC',
    askedAt: '2026-12-14T08:10:00.000Z',
    language: 'bg',
    subject: 'self',
    wish: 'copy',
    answerBy: '2027-01-14',
    isExtended: false,
    closedAt: null,
    outcome: null,
  },
  {
    id: '7c04d2e1-5b6d-4e8f-9a0b-1c2d3e4f5b06',
    number: '7C04-D2E1',
    askedAt: '2026-09-20T17:45:00.000Z',
    language: 'en',
    subject: 'deceased',
    wish: 'deletion',
    answerBy: '2026-12-20',
    isExtended: true,
    closedAt: null,
    outcome: null,
  },
];

/** What waits for a look: a photograph that nobody has, and a recording that one of us has taken. */
export const REVIEWS: ReviewQueue['items'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b11',
    ...{ kind: 'photo', title: 'Жътва край реката', sentAt: '2026-12-20T08:10:00.000Z' },
    places: [{ id: '12', name: 'Белица', kind: 'village', municipality: 'Трявна' }],
    ...{ reasons: ['new_contributor', 'living'], notBefore: null },
    ...{ hiddenAt: null, taken: null },
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b12',
    ...{ kind: 'audio', title: null, sentAt: '2026-12-21T17:45:00.000Z', places: [] },
    ...{ reasons: ['recording'], notBefore: '2027-01-04T17:40:00.000Z' },
    hiddenAt: null,
    taken: { until: '2026-12-23T06:00:00.000Z', isYours: true },
  },
];

/** Two lost accounts: one still needs a second colleague, for the other the week has passed. */
export const RECOVERIES = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b11',
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b12',
    isYours: false,
    state: 'asked',
    until: null,
    opened: {
      at: '2026-12-21T09:40:00.000Z',
      by: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b13', name: 'Мария Примерова' },
      check: 'knows_account',
    },
    isOpenedByYou: false,
    objectedAt: null,
    approved: null,
    ended: null,
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b14',
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b15',
    isYours: false,
    state: 'ready',
    until: '2027-01-13T08:00:00.000Z',
    opened: {
      at: '2026-12-13T08:00:00.000Z',
      by: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b16', name: null },
      check: 'seen',
    },
    isOpenedByYou: true,
    objectedAt: null,
    approved: {
      at: '2026-12-14T08:00:00.000Z',
      by: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b13', name: 'Мария Примерова' },
      check: 'old_contact',
    },
    ended: null,
  },
];

/** What stands in the record: a colleague opened an account, and somebody got a role on the server. */
export const ACTS = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b01',
    at: '2026-12-21T15:20:00.000Z',
    action: 'member_opened',
    by: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b02', name: 'Рада' },
    to: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b03',
    request: null,
    settlement: null,
    item: null,
    purpose: 'recovery',
    reason: 'Искане 3F2A-91BC, нов телефон',
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b04',
    at: '2026-12-21T09:30:00.000Z',
    action: 'roles_changed',
    by: null,
    to: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b02',
    request: null,
    settlement: null,
    item: null,
    purpose: null,
    reason: null,
  },
];

/** What members may correct on the page of a village, and what somebody has suggested there. */
const PLACE = { id: '1847', name: 'Жеравна', kind: 'village', municipality: 'Котел' } as const;
const FORMER = {
  language: 'bg',
  name: 'Руси Чорбаджи',
  kind: 'former',
  since: null,
  until: 1877,
} as const;
const PLACE_PAGE: OpenedPlacePage = {
  place: PLACE,
  language: null,
  version: 1,
  facts: {
    ours: null,
    point: { latitude: 42.8347, longitude: 26.4539 },
    names: [
      { ...FORMER, name: 'Башкьой', until: 1890, source: 'geonames' },
      {
        ...FORMER,
        language: 'tr',
        name: 'Başköy',
        kind: 'foreign',
        until: null,
        source: 'wikidata',
      },
    ],
    history: null,
  },
  canDecide: false,
};
/** The same page for somebody who decides: one correction is on it already, and two wait. */
const DECIDED_PAGE: OpenedPlacePage = {
  ...PLACE_PAGE,
  version: 2,
  facts: {
    ...PLACE_PAGE.facts,
    names: [...PLACE_PAGE.facts.names, { ...FORMER, source: 'members' }],
  },
  canDecide: true,
};
const WAITING: WaitingCorrections['corrections'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5c03',
    place: PLACE,
    sentAt: '2026-12-19T20:15:00+02:00',
    changes: {
      point: { before: PLACE_PAGE.facts.point, after: { latitude: 42.836, longitude: 26.46 } },
    },
    source: 'Живея там.',
    fits: true,
    isYours: false,
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a01',
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5c04',
    place: PLACE,
    sentAt: '2026-12-20T09:30:00+02:00',
    changes: { names: [{ before: null, after: { ...FORMER, until: 1880, source: 'members' } }] },
    source: 'Стар нотариален акт.',
    fits: false,
    isYours: true,
    member: null,
  },
];
const VERSIONS: PlaceVersions['versions'] = [
  {
    number: 2,
    madeAt: '2026-12-10T11:00:00+02:00',
    facts: DECIDED_PAGE.facts,
    source: 'Чух го от дядо си.',
    restored: null,
  },
  {
    number: 1,
    madeAt: '2026-12-01T08:00:00+02:00',
    facts: PLACE_PAGE.facts,
    source: null,
    restored: null,
  },
];
/** An album of which nothing has been told yet. */
const ITEM: OwnItemPage = {
  ...{ state: 'draft', changedAt: '2026-12-19T10:00:00.000Z', places: [], mentions: [], files: [] },
  ...{ consents: [], giver: null, givers: [], interview: null, decision: null, covered: null },
  facts: {
    ...{ kind: 'album', title: null, description: null, dated: null, date: null },
    ...{ settlements: [], holder: null, institution: null, source: null, rights: null },
    ...{ rightsNote: null, language: null, showsLiving: null },
  },
};

/** A recording in two parts of which its contributor has told nothing yet. */
const RECORDING: OwnItemPage = {
  ...ITEM,
  facts: { ...ITEM.facts, kind: 'audio' },
  interview: {
    form: null,
    story: null,
    chapters: [],
    speakers: [],
    homes: [],
    written: [],
    hasProgram: false,
  },
  files: [1840, 655].map((seconds, part) => ({
    ...{ id: `018f0000-0000-7000-8000-00000000050${part}`, type: 'audio/mpeg', size: 9_000_000 },
    ...{ state: 'ready', views: ['original', 'sound'], hidden: [], muted: [], seconds },
    wave: Array.from({ length: 400 }, (_, at) => 90 + Math.round(80 * Math.sin(at * at))),
  })),
};

const ITEMS: OwnItemsPage['items'] = [
  {
    ...{ id: '018f0000-0000-7000-8000-000000000401', kind: 'photo', title: 'Жътва край реката' },
    ...{ state: 'in_review', changedAt: '2026-12-20T10:00:00.000Z', first: null, views: 0 },
  },
  {
    ...{ id: '018f0000-0000-7000-8000-000000000402', kind: 'album', title: null },
    ...{ state: 'draft', changedAt: '2026-12-19T10:00:00.000Z', first: null, views: 0 },
  },
];

/** What the same member finds under "My items". */
const PUBLISHED_ITEM: OwnItemsPage['items'][number] = {
  ...{ id: '018f0000-0000-7000-8000-000000000404', kind: 'audio', title: 'Разговор за мелницата' },
  ...{ state: 'published', changedAt: '2026-12-11T10:00:00.000Z', first: null, views: 41 },
};
const ITEMS_IN_SUM: OwnItemsInSum = { drafts: 1, waiting: 1, published: 1, hidden: 0, views: 41 };
const ITEM_LINKS: LinksPage['links'] = [
  {
    ...{ id: '018f0000-0000-7000-8000-000000000502', madeAt: '2026-12-20T10:00:00.000Z' },
    ...{ endsAt: '2027-01-03T10:00:00.000Z', openedAt: null, openedBy: null },
  },
  {
    ...{ id: SHARED_LINK, madeAt: '2026-12-18T10:00:00.000Z' },
    ...{ endsAt: '2027-01-01T10:00:00.000Z', openedAt: '2026-12-19T10:00:00.000Z' },
    openedBy: 'Донка Примерова',
  },
];

/** What somebody sees to whom a link was sent. */
const SHARED: SharedItemPage = {
  isPublic: false,
  item: {
    ...{ kind: 'photo', title: 'Жътва край реката', description: 'Почивка по пладне.' },
    ...{ dated: null, date: { edtf: '1936-07', calendar: null }, institution: null },
    ...{ source: 'от албума на семейството', rights: 'own_work', language: null },
    mentions: [
      {
        ...{ id: '018f0000-0000-7000-8000-000000000601', role: 'shown', name: 'баба Донка' },
        ...{ bornIn: 1891, diedIn: 1974 },
      },
    ],
    pictures: [{ first: 1, pages: 1, width: 2400, height: 1800 }],
  },
  places: [{ id: '1847', name: 'Бачково', kind: 'village', municipality: 'Асеновград' }],
  homes: [],
};

/** A page of a book as a program has read it, and as somebody has corrected it since. */
const TEXT_PAGE: OpenedText = {
  item: { id: EXAMPLES.book, title: 'Песни от нашия край', language: 'bg', pages: 120 },
  number: 1,
  size: { width: 1700, height: 2400 },
  sound: null,
  version: 2,
  text: 'ПѢСНИ\nотъ нашия край\n\nСъбрани отъ единъ учитель',
  isChecked: false,
  takesEffect: true,
  canDecide: true,
  own: {
    ...{ state: 'accepted', sentAt: '2026-12-20T10:00:00.000Z' },
    ...{ reason: null, text: null },
  },
};
const TEXT_VERSIONS: TextVersions['versions'] = [
  {
    ...{ number: 2, madeAt: '2026-12-20T10:00:00.000Z', isChecked: false, restored: null },
    changes: [{ at: 1, before: ['огъ нашия край'], after: ['отъ нашия край'] }],
    member: null,
  },
  {
    ...{ number: 1, madeAt: null, isChecked: false, restored: null },
    ...{ changes: [], member: null },
  },
];
/** What others have found in the same book, for whoever decides. */
const WAITING_TEXTS: WaitingTextCorrections['corrections'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a90',
    item: { id: EXAMPLES.book, title: 'Песни от нашия край' },
    ...{ number: 12, sentAt: '2026-12-21T10:00:00.000Z' },
    changes: [{ at: 3, before: ['Хубава си, моя торо,'], after: ['Хубава си, моя горо,'] }],
    ...{ sound: null, isWhole: true, fits: true, isYours: false, member: null },
  },
];

const CORRECTIONS: OwnCorrections['corrections'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5c02',
    place: PLACE,
    sentAt: '2026-12-20T09:30:00+02:00',
    changes: {
      point: { before: PLACE_PAGE.facts.point, after: { latitude: 42.836, longitude: 26.46 } },
    },
    source: 'Живея там.',
    state: 'waiting',
    decidedAt: null,
    reason: null,
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5c01',
    place: PLACE,
    sentAt: '2026-12-02T18:05:00+02:00',
    changes: { names: [{ before: null, after: { ...FORMER, source: 'members' } }] },
    source: 'Чух го от дядо си.',
    state: 'declined',
    decidedAt: '2026-12-05T10:00:00+02:00',
    reason: 'Пратиха ни две различни обяснения за това име. Намери ли го в книга, пиши ни пак.',
  },
];

const STEWARDSHIPS: OwnStewardships = {
  mayApply: true,
  stewardships: [
    {
      id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5e01',
      place: { id: '3667', name: 'Поморие', kind: 'town', municipality: null },
      since: '2026-12-11T10:00:00+02:00',
      shownAs: 'Донка Примерова, учителка',
    },
  ],
  applications: [
    {
      id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5e02',
      place: { id: '2332', name: 'Ковачевица', kind: 'village', municipality: 'Гърмен' },
      sentAt: '2026-12-02T18:05:00+02:00',
      state: 'declined',
      decidedAt: '2026-12-05T10:00:00+02:00',
      reason: 'Напиши ни малко повече за това какво те свързва със селото.',
    },
  ],
};
const APPLICATIONS: StewardApplications['applications'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5e03',
    place: PLACE,
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a01',
    isYours: false,
    why: 'Там е къщата на дядо ми.\nПазя снимки и писма от селото и познавам старите хора.',
    shownAs: 'Донка Примерова, учителка',
    sentAt: '2026-12-19T20:15:00+02:00',
    stewards: 0,
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5e04',
    place: { id: '3667', name: 'Поморие', kind: 'town', municipality: null },
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a02',
    isYours: true,
    why: 'Пиша книга за риболова в стария град.',
    shownAs: null,
    sentAt: '2026-12-20T09:30:00+02:00',
    stewards: 2,
  },
];

const TOLD: OwnMissingPlaces['places'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f6001',
    name: 'Примерна махала',
    kind: 'quarter',
    status: 'existing',
    near: PLACE,
    sentAt: '2026-12-20T18:05:00+02:00',
    state: 'waiting',
    decidedAt: null,
    reason: null,
    became: null,
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f6002',
    name: 'Примерни колиби',
    kind: 'huts',
    status: 'abandoned',
    near: PLACE,
    sentAt: '2026-12-02T18:05:00+02:00',
    state: 'accepted',
    decidedAt: '2026-12-05T10:00:00+02:00',
    reason: null,
    became: { id: '30000', name: 'Примерни колиби', kind: 'huts', municipality: 'Котел' },
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f6003',
    name: 'Горен край',
    kind: 'quarter',
    status: 'existing',
    near: PLACE,
    sentAt: '2026-12-01T18:05:00+02:00',
    state: 'declined',
    decidedAt: '2026-12-05T10:00:00+02:00',
    reason: 'Така наричат няколко улици в селото. Напиши ни за тях в историята му.',
    became: null,
  },
];
/** What the archive has, whatever somebody looks for. */
const FOUND: ArchiveFound = {
  ...{ count: 3, isMore: false, next: null, place: null, area: null },
  items: [
    {
      ...{ id: EXAMPLES.photo, kind: 'photo', title: 'Сватбата на баба Донка' },
      ...{ dated: '3 март 1911', date: { edtf: '1911-03-03', calendar: 'julian' } },
      settlements: [{ id: '12', name: 'Белица', nameLatin: 'Belitsa' }],
      ...{ picture: { width: 2400, height: 1800 }, seconds: null, extract: null },
    },
    {
      ...{ id: EXAMPLES.talk, kind: 'audio', title: 'За билките' },
      ...{ dated: null, date: { edtf: '2026', calendar: null }, picture: null, seconds: 754 },
      settlements: [{ id: VILLAGE, name: 'Ковачевица', nameLatin: 'Kovachevitsa' }],
      extract: {
        where: 'texts',
        parts: [
          { text: '…мащерката се бере по Еньовден, преди ', isFound: false },
          { text: 'изгрев', isFound: true },
          { text: ', докато росата е още на нея…', isFound: false },
        ],
      },
    },
    {
      ...{ id: EXAMPLES.book, kind: 'book', title: 'Село Ковачевица в миналото' },
      ...{ dated: 'около 1926', date: { edtf: '1926~', calendar: null }, settlements: [] },
      ...{ picture: { width: 1700, height: 2400 }, seconds: null, extract: null },
    },
  ],
};

const MISSING: MissingPlaces['places'] = [
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f6004',
    name: 'Примерна махала',
    kind: 'quarter',
    status: 'existing',
    near: PLACE,
    sentAt: '2026-12-19T20:15:00+02:00',
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a01',
    point: { latitude: 42.8367, longitude: 26.4551 },
    history: 'Няколко къщи над реката.\nДо войната там е имало и воденица.',
    source: 'Дядо ми е роден там.',
    alike: [
      { ...PLACE, id: '2332', name: 'Ковачевица', municipality: 'Гърмен', status: 'existing' },
      { ...PLACE, id: '13', name: 'Пустото', kind: 'hamlet', status: 'abandoned' },
    ],
  },
  {
    id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f6005',
    name: 'Примерни колиби',
    kind: 'huts',
    status: 'flooded',
    near: { id: '3667', name: 'Поморие', kind: 'town', municipality: null },
    sentAt: '2026-12-20T09:30:00+02:00',
    member: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a02',
    point: null,
    history: null,
    source: 'Видях ги на стара карта.',
    alike: [],
  },
];

/** The pages that only our team sees. Whoever opens them here belongs to it. */
const TEAM_PAGES: readonly string[] = [
  PAGES.team,
  PAGES.record,
  PAGES.review,
  PAGES.reports,
  PAGES.deaths,
  PAGES.requests,
  PAGES.recoveries,
  PAGES.callers,
  PAGES.applications,
  PAGES['missing-places'],
].flatMap(({ bg, en }) => [bg, en]);

/** Whether somebody opened the page where corrections are decided, and not the one where they are suggested. */
const isDesk = (url: string): boolean =>
  Object.values(PAGES.corrections).some((address) => url.endsWith(address));

/** Goes to somebody whose mailbox is not at Google. */
export const LETTER = { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6d', email: 'rada@example.com' };

/**
 * The site as a visitor gets it, with these differences: the time stands still, somebody is signed
 * in on two devices or comes from Google, and nothing comes from other servers. A plain area of the
 * same size takes the place of each photograph.
 */
export const test = plain.extend({
  page: async ({ page, baseURL }, use) => {
    const mistakes: string[] = [];
    page.on('pageerror', ({ message }) => {
      if (!isInterrupted(message, baseURL)) mistakes.push(message);
    });
    await page.clock.setFixedTime('2026-12-22T09:00:00+02:00');
    await page.route(
      ({ origin }) => origin !== baseURL,
      (route) => route.abort(),
    );
    await page.route('**/_next/image?*', (route, request) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: placeholder(new URL(request.url()).searchParams),
      }),
    );

    for (const items of ['archive/items', 'shared-items']) {
      await page.route(`/api/v1/${items}/*/pages/*/views/*`, (route, request) => {
        const isBook = request.url().includes(EXAMPLES.book);
        const [width, height] = isBook ? [1700, 2400] : [2400, 1800];
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: area(width, height, '#7a8a6a'),
        });
      });
    }

    // Only members search the archive, and on that page this browser knows that it belongs to one.
    await page.addInitScript(() => {
      if (/\/(?:arhiv|archive)\?/u.test(location.href)) localStorage.setItem('signed-in', 'yes');
    });
    await page.route('/api/v1/profile', (route) =>
      route.fulfill({
        json: {
          profile: null,
          sessions: DEVICES,
          broughtOver: null,
          leavesAt: null,
          suspension: null,
          roles: TEAM_PAGES.includes(new URL(page.url()).pathname) ? ['admin'] : [],
        },
      }),
    );
    await page.route('/api/v1/account', (route) => route.fulfill({ json: ACCOUNT }));
    await page.route('/api/v1/consents', (route) =>
      route.fulfill({ json: { consents: CONSENTS } }),
    );
    await page.route('/api/v1/account/notification-wishes', (route) =>
      route.fulfill({ json: NOTIFICATION_WISHES }),
    );
    await page.route('/api/v1/account/notifications/seen', (route) => route.fulfill({ json: {} }));
    await page.route('/api/v1/account/notifications?*', (route) =>
      route.fulfill({ json: { notifications: NEWS, next: null } }),
    );
    await page.route('/api/v1/settlements/1847/content', (route) =>
      route.fulfill({ json: isDesk(page.url()) ? DECIDED_PAGE : PLACE_PAGE }),
    );
    await page.route('/api/v1/corrections?*', (route) =>
      route.fulfill({ json: { corrections: WAITING, next: null } }),
    );
    await page.route('/api/v1/settlements/1847/versions?*', (route) =>
      route.fulfill({ json: { versions: VERSIONS, next: null } }),
    );
    await page.route('/api/v1/archive/items/*/pages/*/correction', (route) =>
      route.fulfill({ json: TEXT_PAGE }),
    );
    await page.route('/api/v1/archive/items/*/pages/*/versions?*', (route) =>
      route.fulfill({ json: { versions: TEXT_VERSIONS, next: null } }),
    );
    await page.route('/api/v1/archive/text-corrections?*', (route) =>
      route.fulfill({ json: { corrections: WAITING_TEXTS, next: null } }),
    );
    await page.route('/api/v1/account/corrections?*', (route) =>
      route.fulfill({ json: { corrections: CORRECTIONS, next: null } }),
    );
    await page.route('/api/v1/account/stewardships', (route) =>
      route.fulfill({ json: STEWARDSHIPS }),
    );
    await page.route('/api/v1/account/items/*', (route, request) =>
      route.fulfill({ json: request.url().endsWith('403') ? RECORDING : ITEM }),
    );
    await page.route('/api/v1/account/items?*', (route, request) => {
      const only = new URL(request.url()).searchParams.get('only');
      const items = [...ITEMS, ...(only ? [PUBLISHED_ITEM] : [])].filter(
        ({ state }) => !only || (state === 'draft') === (only === 'drafts'),
      );
      return route.fulfill({ json: { items, next: null } });
    });
    await page.route('/api/v1/account/archive', (route) => route.fulfill({ json: ITEMS_IN_SUM }));
    await page.route('/api/v1/archive/items/*/links', (route) =>
      route.fulfill({ json: { links: ITEM_LINKS } }),
    );
    await page.route('/api/v1/archive/items/*/visits', (route) => route.fulfill({ json: {} }));
    await page.route('/api/v1/shared-items/*', (route) => route.fulfill({ json: SHARED }));
    await page.route('/api/v1/account/takedowns', (route) =>
      route.fulfill({ json: { takedowns: [] } }),
    );
    await page.route('/api/v1/archive/items?*', (route) => route.fulfill({ json: FOUND }));
    await page.route('/api/v1/reports/receipts', (route) => route.fulfill({ json: REPORT }));
    await page.route('/api/v1/account/missing-places', (route) =>
      route.fulfill({ json: { places: TOLD } }),
    );
    await page.route('/api/v1/staff/missing-places?*', (route) =>
      route.fulfill({ json: { places: MISSING, next: null } }),
    );
    await page.route('/api/v1/staff/steward-applications?*', (route) =>
      route.fulfill({ json: { applications: APPLICATIONS, next: null } }),
    );
    await page.route('/api/v1/staff/reviews?*', (route) =>
      route.fulfill({ json: { items: REVIEWS, next: null } }),
    );
    await page.route('/api/v1/staff/acts*', (route) =>
      route.fulfill({ json: { acts: ACTS, next: null } }),
    );
    await page.route('/api/v1/figures', (route) => route.fulfill({ json: { years: YEARS } }));
    await page.route('/api/v1/staff/reports*', (route) =>
      route.fulfill({ json: { reports: REPORTS, next: null } }),
    );
    await page.route('/api/v1/account/recognitions?*', (route) =>
      route.fulfill({ json: { recognitions: RECOGNISED, next: null } }),
    );
    await page.route('/api/v1/staff/recognitions?*', (route) =>
      route.fulfill({ json: { recognitions: TO_DECIDE, next: null } }),
    );
    await page.route('/api/v1/staff/deaths*', (route) =>
      route.fulfill({ json: { deaths: DEATHS, next: null } }),
    );
    await page.route('/api/v1/staff/data-requests*', (route) =>
      route.fulfill({ json: { requests: REQUESTS, next: null } }),
    );
    await page.route('/api/v1/staff/recoveries*', (route) =>
      route.fulfill({ json: { recoveries: RECOVERIES, next: null } }),
    );
    await page.route('/api/v1/provider-visits/confirmations', (route) =>
      route.fulfill({ json: { letter: LETTER } }),
    );

    await use(page);
    expect(mistakes, 'errors in the scripts of the page').toEqual([]);
  },
});

/**
 * WebKit complains like this when somebody leaves a page that is still waiting for an answer, even
 * if the page deals with it. Requests to our own server can not fail these checks in any other way.
 */
const isInterrupted = (message: string, ours: string | undefined) =>
  ours !== undefined &&
  message.startsWith(`/${new URL(ours).host}/`) &&
  message.endsWith(' due to access control checks.');

function placeholder(asked: URLSearchParams): string {
  const { width, height } = PICTURES.find(({ src }) => src === asked.get('url')) ?? {
    width: 3,
    height: 2,
  };
  const wide = Number(asked.get('w'));
  return area(wide, (wide * height) / width, '#7a8a6a');
}

/** A picture of one colour. */
export const area = (width: number, height: number, colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${colour}"/></svg>`;

/**
 * Opens a page and waits until everything that loads later is there, also far below, and until React has
 * taken the page over. Before that React would put back whatever a test changes.
 */
export async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.getByRole('main').evaluate(async (main) => {
    // React marks every part of the page once it knows it.
    while (!Object.keys(main).some((name) => name.startsWith('__reactFiber$'))) {
      await new Promise(requestAnimationFrame);
    }
    // What only the browser knows, such as the address, it puts in place a few tasks later, and a
    // list begins to load only then. React hands itself its tasks as messages, and ours queue up
    // behind them, so this waits for React however busy the computer is. Two turns are enough.
    for (let turn = 0; turn < 10; turn += 1) {
      await new Promise((done) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = done;
        port2.postMessage(null);
      });
    }
  });
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: '…' })).toHaveCount(0);
  await page.evaluate(async () => {
    for (const picture of document.images) picture.loading = 'eager';
    await Promise.all([
      document.fonts.ready,
      ...Array.from(document.images, (picture) => picture.decode().catch(() => undefined)),
    ]);
  });
}
