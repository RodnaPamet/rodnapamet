import type { OpenedReview, ReviewQueue } from '@rodnapamet/contracts';

export type Waiting = ReviewQueue['items'][number];

export const LIST = '/api/v1/staff/reviews';
export const ID = '018f0000-0000-7000-8000-000000000501';
export const OTHER_ID = '018f0000-0000-7000-8000-000000000502';
export const FILE = '018f0000-0000-7000-8000-000000000503';
export const SECOND_FILE = '018f0000-0000-7000-8000-000000000504';
export const MEMBER = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';

const BELITSA = { id: '12', name: 'Белица', kind: 'village', municipality: 'Трявна' };

export const WAITING: Waiting = {
  ...{ id: ID, kind: 'photo', title: 'Жътва край реката', sentAt: '2026-12-14T08:10:00.000Z' },
  ...{ places: [BELITSA], reasons: ['new_contributor', 'living'], notBefore: null },
  ...{ hiddenAt: null, taken: null },
};
export const OTHER: Waiting = { ...WAITING, id: OTHER_ID, kind: 'audio', title: null, places: [] };

const file = (id: string) => ({
  ...{ id, type: 'image/jpeg', size: 9, state: 'ready' as const, hidden: [], muted: [] },
  views: ['original' as const, 'small' as const, 'medium' as const],
});

/** A photograph of somebody who may be alive, just as it was sent. */
export const PHOTO: OpenedReview = {
  ...{ until: '2026-12-23T07:00:00.000Z', sentAt: WAITING.sentAt, reasons: WAITING.reasons },
  ...{ notBefore: null, hiddenAt: null, takedown: null },
  checks: ['words', 'pictures', 'living', 'rights'],
  ...{
    member: null,
    hasLeft: false,
    given: null,
    interview: null,
    numbers: [],
    decisions: [],
    covered: null,
    isInWork: false,
  },
  facts: {
    ...{ kind: 'photo', title: 'Жътва край реката', description: 'Първият ред.\n\nВторият ред.' },
    ...{ dated: 'лятото на 1903 г.', date: { edtf: '1903-07-12', calendar: 'julian' } },
    ...{ settlements: ['12'], holder: 'contributor', institution: null, source: null },
    ...{ rights: 'author_unknown', rightsNote: null, language: null, showsLiving: true },
  },
  places: [BELITSA],
  mentions: [
    {
      ...{ id: '018f0000-0000-7000-8000-000000000505', role: 'shown', name: 'Донка Примерова' },
      ...{ declared: 'deceased', bornIn: 1880, diedIn: 1951, position: { x: 200, y: 300 } },
    },
  ],
  files: [file(FILE), file(SECOND_FILE)],
  consents: [
    {
      ...{ id: '018f0000-0000-7000-8000-000000000506', way: 'spoken' },
      ...{ givenAt: '2026-12-13T08:10:00.000Z', worth: 'overtaken' },
    },
  ],
};

/** Two scanned pages and a picture, with somebody's personal number on the second page. */
export const BOOK: OpenedReview = {
  ...PHOTO,
  facts: {
    ...PHOTO.facts,
    ...{ kind: 'book', title: 'Бележник', description: null, date: null, showsLiving: false },
    ...{ rights: 'permission', rightsNote: 'Писмо от наследниците.', institution: 'Читалище' },
  },
  files: [{ ...file(FILE), type: 'application/pdf', pages: 2 }, file(SECOND_FILE)],
  ...{ mentions: [], consents: [], numbers: [{ file: FILE, page: 2 }] },
};

const DONKA = '018f0000-0000-7000-8000-000000000507';
const ANA = '018f0000-0000-7000-8000-000000000508';
const sound = { type: 'audio/mpeg', views: ['original' as const, 'sound' as const] };

/** An interview of more than ten minutes and a short second part, with a silent place in each. */
export const TALK: OpenedReview = {
  ...PHOTO,
  ...{ reasons: ['recording'], checks: ['words', 'living', 'sound', 'consent', 'rights'] },
  facts: {
    ...PHOTO.facts,
    ...{ kind: 'audio', title: 'Разговор с баба Донка', description: null, language: 'bg' },
  },
  files: [
    { ...file(FILE), ...sound, seconds: 700, wave: [0, 200], muted: [{ from: 65, to: 70 }] },
    { ...file(SECOND_FILE), ...sound, seconds: 30, wave: [90], muted: [{ from: 3, to: 5 }] },
  ],
  numbers: [{ file: FILE, page: 2 }],
  interview: {
    ...{ form: 'values', story: null, homes: [BELITSA] },
    chapters: [
      { file: FILE, second: 20, question: 1, title: null },
      { file: SECOND_FILE, second: 10, question: null, title: 'За сватбата' },
    ],
    speakers: [
      {
        who: {
          ...{ id: DONKA, name: 'баба Донка', declared: 'living', age: 84 },
          ...{ relation: 'grandparent', settlement: '12', shownAs: 'initials' },
        },
        consent: {
          ...{ way: 'spoken', givenAt: '2026-12-01T08:10:00.000Z', worth: 'stands' },
          ...{ isNamed: false, heard: { file: SECOND_FILE, from: 7, to: 15 } },
        },
      },
      { who: { id: ANA, relation: 'self' }, consent: null },
    ],
  },
};
