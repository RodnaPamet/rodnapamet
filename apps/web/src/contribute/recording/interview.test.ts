// @vitest-environment jsdom
import type { InterviewBody } from '@rodnapamet/contracts';
import { describe, expect, it, vi } from 'vitest';
import { answer, asked, startAfresh } from '../../../tests/answers.ts';
import {
  type Chapter,
  inTheirOrder,
  interviewKeeperOf,
  interviewOf,
  nextQuestion,
  type OwnInterview,
  partsOf,
  placeIn,
  titleOf,
  withForm,
  withMoment,
  withoutMoment,
} from './interview.ts';

const QUESTIONS = ['Тайната на здравото семейство е…', 'Любимата ми билка е…'];
const at = (file: string, second: number, question: number | null = null): Chapter => ({
  ...{ file, second, question, title: question === null ? `на ${String(second)}` : null },
});
const INTERVIEW: InterviewBody = {
  ...{ form: 'values', story: null, chapters: [at('a', 5, 1)], speakers: [], muted: [] },
};

describe('an interview that the server tells', () => {
  it('is asked back from it in the same words', () => {
    const who: OwnInterview['speakers'][number]['who'] = {
      ...{ id: 'd', name: 'баба Донка', declared: 'deceased', bornIn: 1903, diedIn: 1990 },
      ...{ age: 80, relation: 'grandparent', settlement: '11', shownAs: 'age' },
    };
    const { settlement, ...rest } = who;
    expect(
      interviewOf(
        {
          ...INTERVIEW,
          chapters: [],
          homes: [],
          written: [],
          hasProgram: false,
          speakers: [{ who, consent: null }],
        },
        [
          { id: 'a', muted: [{ from: 1, to: 2 }] },
          { id: 'b', muted: [] },
        ],
      ),
    ).toEqual({
      ...{ ...INTERVIEW, chapters: [], speakers: [{ ...rest, home: settlement }] },
      muted: [{ file: 'a', moments: [{ from: 1, to: 2 }] }],
    });
  });

  it('claims nothing of a speaker of whom it knows nothing', () => {
    const speaker = { who: { id: 'd' }, consent: null };
    const { speakers } = interviewOf(
      { ...INTERVIEW, homes: [], written: [], hasProgram: false, speakers: [speaker] },
      [],
    );
    expect(speakers).toEqual([
      {
        ...{ id: 'd', name: '', declared: 'unknown', bornIn: null, diedIn: null, age: null },
        ...{ relation: 'other', home: null, shownAs: 'initials' },
      },
    ]);
  });
});

describe('the keeper of an interview', () => {
  it('sends the whole of it with what has changed, and nothing if nothing has', async () => {
    startAfresh();
    const onKept = vi.fn();
    const keep = interviewKeeperOf('/interview', INTERVIEW, onKept);
    expect(await keep({})).toBe('kept');
    expect(onKept).not.toHaveBeenCalled();
    answer(200);
    expect(await keep({ chapters: [] })).toBe('kept');
    const changed = { ...INTERVIEW, chapters: [] };
    expect(asked()).toEqual(['PUT /interview', changed]);
    expect(onKept).toHaveBeenCalledWith(changed);
  });
});

describe('the parts of a recording', () => {
  const file = { type: 'audio/mpeg', size: 1, state: 'ready', hidden: [], muted: [] } as const;

  it('are those that can be heard already, each with the number that it has among all', () => {
    const parts = partsOf(
      {
        files: [
          { ...file, id: 'a', views: ['original'], state: 'arrived' },
          { ...file, id: 'b', views: ['original', 'sound'], seconds: 90 },
          { ...file, id: 'c', views: ['sound'] },
        ],
      },
      '/files/{id}/views/{name}',
      (number) => `Част ${String(number)}`,
    );
    expect(parts).toEqual([
      { file: 'b', name: 'Част 2', src: '/files/b/views/sound', seconds: 90, wave: [] },
    ]);
  });

  it('are named only where there is more than one', () => {
    const part = { name: 'Част 1', src: '', seconds: 9, wave: [] };
    const parts = [
      { ...part, file: 'a' },
      { ...part, file: 'b', name: 'Част 2' },
    ];
    expect(placeIn(parts, { file: 'b', second: 125 })).toBe('Част 2, 2:05');
    expect(placeIn(parts, { file: 'gone', second: 125 })).toBe('2:05');
    expect(placeIn(parts.slice(0, 1), { file: 'a', second: 125 })).toBe('2:05');
  });
});

describe('chapters', () => {
  it('are told as they are heard', () => {
    const chapters = [at('b', 3), at('a', 40), at('a', 7)];
    expect(inTheirOrder(chapters, [{ file: 'a' }, { file: 'b' }])).toEqual([
      ...[at('a', 7), at('a', 40), at('b', 3)],
    ]);
  });

  it('lead to the first question that has none', () => {
    expect(nextQuestion([])).toBe(1);
    expect(nextQuestion([at('a', 1, 1), at('a', 2, 3)])).toBe(2);
    expect(nextQuestion(Array.from({ length: 13 }, (_, place) => at('a', place, place + 1)))).toBe(
      null,
    );
  });

  it('are called by their question, unless they have a title', () => {
    expect(titleOf(at('a', 1, 2), QUESTIONS)).toBe('Любимата ми билка е…');
    expect(titleOf(at('a', 1), QUESTIONS)).toBe('на 1');
    expect(titleOf({ ...at('a', 1), title: null }, QUESTIONS)).toBe('');
  });

  it('keep the words of their question when the talk turns out to be another', () => {
    const chapters = [at('a', 1, 2), at('a', 9)];
    expect(withForm(chapters, 'values', QUESTIONS)).toBe(chapters);
    expect(withForm(chapters, 'talk', QUESTIONS)).toEqual([
      { file: 'a', second: 1, question: null, title: 'Любимата ми билка е…' },
      at('a', 9),
    ]);
  });
});

describe('the silence in a recording', () => {
  const moment = { from: 5, to: 8 };
  const muted = [
    { file: 'a', moments: [moment, { from: 20, to: 30 }] },
    { file: 'b', moments: [] },
  ];

  it('grows by a moment, and is one where two of them touch', () => {
    expect(withMoment([], { file: 'a', moment })).toEqual([{ file: 'a', moments: [moment] }]);
    expect(withMoment(muted, { file: 'a', moment: { from: 8, to: 21 } })).toEqual([
      { file: 'b', moments: [] },
      { file: 'a', moments: [{ from: 5, to: 30 }] },
    ]);
  });

  it('shrinks by a moment, and remembers that it was asked about', () => {
    expect(withoutMoment(muted, { file: 'a', moment })).toEqual([
      { file: 'a', moments: [{ from: 20, to: 30 }] },
      { file: 'b', moments: [] },
    ]);
  });
});
