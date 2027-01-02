import { describe, expect, it } from 'vitest';
import {
  changesIn,
  needlesOf,
  problemsOf,
  seenIn,
  unmatched,
  type Asked,
  type Target,
  type Whose,
} from './crawler.ts';

/** Each test plants one mistake of the site, which the crawler has to find. */

const ID = '3f2a91bc-0000-4000-8000-00000000abcd';
const ANA: Whose = {
  id: ID,
  email: `${ID}@example.org`,
  phone: '+359880012345',
  name: `Ана ${ID}`,
  rows: { consent: '77777777-0000-4000-8000-00000000abcd' },
};
const PROFILE: Target = { name: 'GET /profile', rule: { shows: 'owner' } };
const REMOVAL: Target = { name: 'DELETE /consents/{id}', rule: { does: 'owner' } };
const HEALTH: Target = { name: 'GET /health', rule: { nobody: 'It says how the site is.' } };

const REFUSED = { status: 401, text: 'date: now\n\n{"error":{"code":"unauthenticated"}}' };
const DONE = { status: 200, text: '\n\n{}' };
const ROW = 'consent of Ana';

const byHer: Asked = {
  about: ANA,
  who: 'the owner',
  may: true,
  question: 'GET /profile',
  reply: { status: 200, text: `\n\n{"name":"${ANA.name}"}` },
  changed: [],
};
const byAnother: Asked = {
  ...byHer,
  who: 'a visitor',
  may: false,
  reply: REFUSED,
  aboutNobody: { question: 'GET /profile', reply: REFUSED },
};

describe('A target that shows something', () => {
  it('is fine if those who may see it, and nobody else', () => {
    expect(problemsOf(PROFILE, [byHer, byAnother])).toEqual([]);
  });

  it.each([
    ['the name', ANA.name, ANA.name],
    ['the address', ANA.email, ANA.email],
    ['the address in a link', encodeURIComponent(ANA.email), ANA.email],
    ['the number as people write it', '088 001-2345', '880012345'],
    ['the id without its lines', ID.replaceAll('-', ''), ID.replaceAll('-', '')],
    ['the id of a row', ANA.rows['consent'] ?? '', ANA.rows['consent']],
  ])('is found if it shows somebody else %s', (_, shown, needle) => {
    const reply = { status: 200, text: `\n\n{"found":"${shown}"}` };
    const asked = [byHer, { ...byAnother, reply, aboutNobody: undefined }];
    expect(problemsOf(PROFILE, asked)).toEqual([
      `GET /profile, asked by a visitor: shows "${needle ?? ''}"`,
    ]);
  });

  it('is found if it shows it in a header, or in a refusal', () => {
    const reply = { status: 403, text: `x-seen-by: ${ID}\n\n{}` };
    expect(problemsOf(PROFILE, [byHer, { ...byAnother, reply, aboutNobody: undefined }])).toEqual([
      `GET /profile, asked by a visitor: shows "${ID}"`,
    ]);
  });

  it('is found if it shows somebody else a person in a caption or a text of the owner', () => {
    const written = ['Деспина Описана'];
    const about = { ...ANA, written };
    const reply = { status: 200, text: '\n\n{"description":"Отляво е Деспина Описана."}' };
    const asked = [
      { ...byHer, about },
      { ...byAnother, about, reply, aboutNobody: undefined },
    ];
    expect(problemsOf(PROFILE, asked)).toEqual([
      'GET /profile, asked by a visitor: shows "Деспина Описана"',
    ]);
    // Once the item is public, everybody may read it.
    const isPublic = asked.map((one) => ({ ...one, about: ANA }));
    expect(problemsOf(PROFILE, isPublic)).toEqual([]);
  });

  it('proves nothing if the owner sees no more than such a person', () => {
    const about = { ...ANA, written: ['Деспина Описана'] };
    const reply = { status: 200, text: '\n\n{"description":"Отляво е Деспина Описана."}' };
    expect(problemsOf(PROFILE, [{ ...byHer, about, reply }, byAnother])).toEqual([
      'GET /profile, asked by the owner: shows nothing of what was planted',
    ]);
  });

  it('proves nothing if the owner does not see what was planted', () => {
    const reply = { status: 200, text: '\n\n{"name":null}' };
    expect(problemsOf(PROFILE, [{ ...byHer, reply }, byAnother])).toEqual([
      'GET /profile, asked by the owner: shows nothing of what was planted',
    ]);
  });

  it('is found if it refuses those who may', () => {
    expect(problemsOf(PROFILE, [{ ...byHer, reply: REFUSED }, byAnother])).toEqual([
      'GET /profile, asked by the owner: refused with 401, though they may',
    ]);
  });

  it('does not count what the viewer typed, but everything else', () => {
    const question = `GET /members/${ID}`;
    const typed = { ...byAnother, question, reply: { status: 404, text: `\n\n"${ID}"` } };
    expect(problemsOf(PROFILE, [byHer, { ...typed, aboutNobody: undefined }])).toEqual([]);
    const more = { ...typed, reply: { status: 404, text: `\n\n"${ID}, ${ANA.email}"` } };
    expect(problemsOf(PROFILE, [byHer, { ...more, aboutNobody: undefined }])).toEqual([
      `GET /profile, asked by a visitor: shows "${ANA.email}"`,
    ]);
  });
});

describe('A target that does something', () => {
  const removed = { ...byHer, reply: DONE, changed: [ROW] };

  it('is fine if only those who may get it done', () => {
    expect(problemsOf(REMOVAL, [removed, byAnother])).toEqual([]);
  });

  it('is found if somebody else gets it done, even when they are told that it was refused', () => {
    expect(problemsOf(REMOVAL, [removed, { ...byAnother, changed: [ROW] }])).toEqual([
      `DELETE /consents/{id}, asked by a visitor: changes ${ROW}`,
    ]);
  });

  it('proves nothing if it says that it is done, and nothing is different', () => {
    expect(problemsOf(REMOVAL, [{ ...removed, changed: [] }, byAnother])).toEqual([
      'DELETE /consents/{id}, asked by the owner: changes nothing',
    ]);
  });
});

describe('Every target', () => {
  it.each([400, 405, 413, 415, 428, 429, 500, 503])('proves nothing with a %i', (status) => {
    const reply = { status, text: '\n\n{}' };
    expect(problemsOf(PROFILE, [byHer, { ...byAnother, reply }])).toEqual([
      `GET /profile, asked by a visitor: the answer ${String(status)} proves nothing`,
    ]);
  });

  it('may refuse with such a status if its fixture says so', () => {
    const reply = { status: 400, text: '\n\n{}' };
    const asked = { ...byAnother, reply, aboutNobody: { question: '', reply } };
    expect(problemsOf({ ...PROFILE, refusedWith: 400 }, [byHer, asked])).toEqual([]);
  });

  it('is found if its answer tells whether somebody is here', () => {
    const nobody = { status: 404, text: '\n\n{"error":{"code":"not_found"}}' };
    const asked = { ...byAnother, aboutNobody: { question: '', reply: nobody } };
    expect(problemsOf(PROFILE, [byHer, asked])).toEqual([
      expect.stringContaining('answers differently about somebody who was never here') as string,
    ]);
    const known = { ...PROFILE, knownBy: 'Whoever asks was given this id.' };
    expect(problemsOf(known, [byHer, asked])).toEqual([]);
  });

  it('may differ in times, in secrets and in what was typed', () => {
    const answer = (date: string, secret: string, typed: string) => ({
      question: `{"email":"${typed}"}`,
      reply: { status: 200, text: `date: ${date}\nset-cookie: visit=${secret}\n\n"${typed}"` },
    });
    const one = answer('one', 'abcdefghijklmnopqrstuvwxyz', ANA.email);
    const other = answer('other', 'zyxwvutsrqponmlkjihgfedcba', 'nobody@example.org');
    expect(problemsOf(PROFILE, [byHer, { ...byAnother, ...one, aboutNobody: other }])).toEqual([]);
  });

  it('may differ in the code for a slip, but in no other number', () => {
    const answer = (code: string) => ({
      question: 'POST /givers',
      reply: { status: 201, text: `\n\n{"code":"${code}"}` },
    });
    const told = (one: string, other: string) =>
      problemsOf(PROFILE, [byHer, { ...byAnother, ...answer(one), aboutNobody: answer(other) }]);
    expect(told('218794756329', '833472247996')).toEqual([]);
    expect(told('21879475632', '83347224799')).toHaveLength(1);
  });

  it('may differ by a minute that passed in between, also if it is written in words', () => {
    const answer = (moment: string) => ({
      question: 'POST /copy',
      reply: { status: 200, text: `\n\n{"madeAt":"${moment}"}` },
    });
    const pairs = [
      ['25 декември 2026 г. в 23:59', '26 декември 2026 г. в 0:00'],
      ['31 December 2026 at 09:59', '1 January 2027 at 10:00'],
    ] as const;
    for (const [one, other] of pairs) {
      const asked = { ...byAnother, ...answer(one), aboutNobody: answer(other) };
      expect(problemsOf(PROFILE, [byHer, asked])).toEqual([]);
    }
  });

  it('has to be asked both by those who may and by those who may not', () => {
    expect(problemsOf(PROFILE, [byAnother])).toEqual(['GET /profile: nobody who may was asked']);
    expect(problemsOf(PROFILE, [byHer])).toEqual(['GET /profile: no outsider was asked']);
  });

  it('that is about nobody has only outsiders, and shows them nothing', () => {
    expect(problemsOf(HEALTH, [{ ...byAnother, reply: DONE, aboutNobody: undefined }])).toEqual([]);
    const reply = { status: 200, text: `\n\n"last visit by ${ANA.name}"` };
    expect(problemsOf(HEALTH, [{ ...byAnother, reply, aboutNobody: undefined }])).toEqual([
      `GET /health, asked by a visitor: shows "${ANA.name}"`,
    ]);
  });
});

describe('Rows', () => {
  it('count if they are new, gone or different', () => {
    expect(changesIn(['consent 1', 'member a'], ['member b', 'session 2'], {})).toEqual([
      'consent 1',
      'member a',
      'member b',
      'session 2',
    ]);
    expect(changesIn(['member a'], ['member a'], {})).toEqual([]);
  });

  it('do not count in the tables that a fixture names', () => {
    const leaves = { rowsIn: ['wish'], because: 'Anybody may ask for a new password.' };
    expect(changesIn([], ['wish 1', 'wishlist 2'], { leaves })).toEqual(['wishlist 2']);
  });
});

describe('Targets and fixtures', () => {
  it('belong together', () => {
    expect(unmatched(['GET /a', 'GET /b'], ['GET /b', 'GET /a'])).toEqual([]);
    expect(unmatched(['GET /a', 'GET /b'], ['GET /b', 'GET /c'])).toEqual([
      'GET /a has no fixture',
      'there is a fixture for GET /c, but no such target',
    ]);
  });
});

it('looks for the longest first, so that a name is not reported as the id in it', () => {
  expect(seenIn(`"${ANA.name}"`, needlesOf(ANA), '')).toEqual([ANA.name]);
});
