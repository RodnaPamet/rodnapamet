import { expect, it } from 'vitest';
import {
  decideCorrection,
  listCorrections,
  listOwnCorrections,
  listVersions,
  openPlacePage,
  restoreVersion,
  suggestCorrection,
} from './corrections.ts';

const NAME = {
  language: 'bg',
  name: 'Белица махала',
  kind: 'local',
  since: null,
  until: null,
} as const;
const FACTS = {
  ours: null,
  point: { latitude: 42.9, longitude: 25.5 },
  names: [NAME],
  history: { text: 'Селото е старо и малко.', source: 'Летопис на Белица, стр. 3' },
} as const;
const WISH = { version: 1, facts: FACTS, source: 'Баба ми казваше така.' } as const;

const isWish = (wish: object) => suggestCorrection.body.safeParse({ ...WISH, ...wish }).success;
const isPage = (facts: object) => isWish({ facts: { ...FACTS, ...facts } });

it('takes the number of a settlement and nothing else', () => {
  const isSettlement = (settlement: string) =>
    openPlacePage.params.safeParse({ settlement }).success;
  expect(isSettlement('11')).toBe(true);
  for (const wrong of ['', '0', '011', '-1', '1.5', '1e3', '1234567890', 'tryavna-11']) {
    expect(isSettlement(wrong), wrong).toBe(false);
  }
});

it('takes a whole page and from where somebody knows it', () => {
  expect(suggestCorrection.body.parse(WISH)).toEqual(WISH);
  expect(isPage({ point: null, names: [], history: null })).toBe(true);
  expect(isWish({ source: '' })).toBe(false);
  expect(isWish({ source: 'знам' })).toBe(false);
  expect(isWish({ version: 0 })).toBe(false);
  expect(isPage({ names: [{ ...NAME, kind: 'present' }] })).toBe(false);
  expect(isPage({ names: [{ ...NAME, name: ' ' }] })).toBe(false);
  expect(isPage({ names: Array.from({ length: 31 }, () => NAME) })).toBe(false);
  expect(isPage({ history: { text: 'Кратко.', source: 'Летопис' } })).toBe(false);
  expect(isPage({ history: { text: FACTS.history.text, source: '' } })).toBe(false);
});

it('takes the number of a person in no text', () => {
  const egn = '7523169263';
  expect(isWish({ source: `Дядо ми, ${egn}` })).toBe(false);
  expect(isPage({ ours: `Село ${egn}` })).toBe(false);
  expect(isPage({ names: [{ ...NAME, name: egn }] })).toBe(false);
  expect(isPage({ history: { ...FACTS.history, text: `Тук е роден ${egn} и е живял.` } })).toBe(
    false,
  );
  expect(isPage({ history: { ...FACTS.history, source: `Документ ${egn}` } })).toBe(false);
});

it('wants a reason to decline, and none to accept', () => {
  const isDecision = (decision: object) => decideCorrection.body.safeParse(decision).success;
  expect(isDecision({ decision: 'accept' })).toBe(true);
  expect(isDecision({ decision: 'decline' })).toBe(false);
  expect(isDecision({ decision: 'decline', reason: 'Не.' })).toBe(false);
  expect(isDecision({ decision: 'decline', reason: 'В летописа пише друго.' })).toBe(true);
  expect(isDecision({ decision: 'decline', reason: 'Питайте мен на 0888 123 456.' })).toBe(false);
});

it('goes on from where a list ended', () => {
  const after = '01890a5d-ac96-774b-bcce-b302099a8057';
  expect(listCorrections.query.parse({ settlement: '12', after })).toEqual({
    settlement: '12',
    after,
  });
  expect(listOwnCorrections.query.parse({})).toEqual({});
  expect(listVersions.query.parse({ before: '7' })).toEqual({ before: '7' });
  expect(listVersions.query.safeParse({ before: '0' }).success).toBe(false);
  expect(restoreVersion.body.safeParse({ number: 1, version: 2 }).success).toBe(true);
  expect(restoreVersion.body.safeParse({ number: 1 }).success).toBe(false);
});

it('tells only what differs', () => {
  const place = { id: '12', name: 'Белица', kind: 'village' as const, municipality: 'Трявна' };
  const added = { before: null, after: { ...NAME, source: 'members' as const } };
  const correction = {
    id: '01890a5d-ac96-774b-bcce-b302099a8057',
    place,
    sentAt: '2027-03-01T08:00:00.000Z',
    changes: { names: [added] },
    source: WISH.source,
    fits: true,
    isYours: false,
    member: null,
  };
  const answer = { corrections: [{ ...correction, email: 'ana@example.org' }], next: null };
  expect(listCorrections.response.parse(answer)).toEqual({
    corrections: [correction],
    next: null,
  });
});
