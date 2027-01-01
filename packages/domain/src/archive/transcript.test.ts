import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { wordsAsked } from './find.ts';
import { momentsFrom, numbersOfMoments } from './muting.ts';
import { MOST_READ } from './reading.ts';
import { clockOf } from './second.ts';
import {
  MOST_SPOKEN,
  NOT_HEARD,
  pageHeardAt,
  pagesOfSound,
  pagesOfSounds,
  pagesOfSpeech,
  secondsOfPage,
  spokenExtractOf,
  spokenLines,
  spokenWords,
  withoutMuted,
  strayTimeIn,
  wrongOfSpeech,
} from './transcript.ts';

describe('spokenLines', () => {
  it.each([
    ['0:05 Родена съм тук.', 5, 'Родена съм тук.'],
    ['12:35 Родена съм тук.', 755, 'Родена съм тук.'],
    ['[12:35] Родена съм тук.', 755, 'Родена съм тук.'],
    ['12:35   Родена съм тук.', 755, 'Родена съм тук.'],
    ['75:10 Родена съм тук.', 4510, 'Родена съм тук.'],
    ['1:02:35 Родена съм тук.', 3755, 'Родена съм тук.'],
    ['01:02:35\tРодена съм тук.', 3755, 'Родена съм тук.'],
    ['12:35', 755, ''],
  ])('knows when "%s" is said', (line, second, text) => {
    expect(spokenLines(line)).toEqual([{ second, text }]);
  });

  it.each([
    'Родена съм тук.',
    'В 12:35 тръгнахме.',
    '12:75 не е време.',
    '12:35:80 не е време.',
    '12:355 не е време.',
    '12:35ч. тръгнахме.',
    '1:2:35 не е време.',
    '1234:05 не е време.',
    '',
  ])('leaves "%s" as it is', (line) => {
    expect(spokenLines(line)).toEqual([{ second: null, text: line }]);
  });

  it('takes an earlier time than the one before for what somebody says', () => {
    expect(spokenLines('1:00 Влакът тръгна в\n0:30 след полунощ.\n1:00 Да.')).toEqual([
      { second: 60, text: 'Влакът тръгна в' },
      { second: null, text: '0:30 след полунощ.' },
      { second: 60, text: 'Да.' },
    ]);
  });

  it('takes a time outside of the page for what somebody says', () => {
    expect(spokenLines('9:59 а\n10:00 б\n19:59 в\n20:00 г', 600, 1200)).toEqual([
      { second: null, text: '9:59 а' },
      { second: 600, text: 'б' },
      { second: 1199, text: 'в' },
      { second: null, text: '20:00 г' },
    ]);
  });
});

describe('pagesOfSpeech', () => {
  it.each([
    [0, 1],
    [1, 1],
    [600, 1],
    [601, 2],
    [43_200, 72],
  ])('has a page for every ten minutes of %i seconds', (seconds, pages) => {
    expect(pagesOfSound(seconds)).toBe(pages);
    expect(pagesOfSpeech('', seconds)).toEqual(Array.from({ length: pages }, () => ''));
  });

  it('puts each line on the page in whose minutes it begins', () => {
    const text = 'Начало.\n[9:59] Едно.\nОще едно.\n10:00 Две.\n\nОще две.\n75:00 Три.\nОще.';
    expect(pagesOfSpeech(text, 1300)).toEqual([
      'Начало.\n9:59 Едно.\nОще едно.',
      '10:00 Две.\n\nОще две.',
      '1:15:00 Три.\nОще.',
    ]);
  });
});

describe('secondsOfPage', () => {
  it('counts from the beginning of the recording, and the last page has no end', () => {
    expect(secondsOfPage(1, 3)).toEqual([0, 600]);
    expect(secondsOfPage(2, 3)).toEqual([600, 1200]);
    expect(secondsOfPage(3, 3)).toEqual([1200, Infinity]);
  });
});

describe('pagesOfSounds', () => {
  const pages = pagesOfSounds([600, 1201, 5]);

  it('counts the pages of all recordings one after another', () => {
    expect(pages).toEqual([
      { part: 0, from: 0, to: Infinity },
      { part: 1, from: 0, to: 600 },
      { part: 1, from: 600, to: 1200 },
      { part: 1, from: 1200, to: Infinity },
      { part: 2, from: 0, to: Infinity },
    ]);
    expect(pagesOfSounds([])).toEqual([]);
  });

  it.each([
    [0, 0, 0],
    [0, 600, 0],
    [1, 0, 1],
    [1, 599.9, 1],
    [1, 600, 2],
    [1, 1201, 3],
    [2, 3, 4],
    [3, 0, 0],
  ])('finds the page of what is heard in part %i at second %f', (part, second, place) => {
    expect(pageHeardAt(pages, { part, second })).toBe(place);
  });
});

describe('withoutMuted', () => {
  const PAGE = 'Начало.\n0:10 Едно.\nОще едно.\n0:20 Две.\n0:30 Три.';
  it.each([
    ['before it', 0, 10, '[…]\n0:10 Едно.\nОще едно.\n0:20 Две.\n0:30 Три.'],
    ['in it', 12, 13, 'Начало.\n0:10 […]\n0:20 Две.\n0:30 Три.'],
    ['exactly it', 20, 30, 'Начало.\n0:10 Едно.\nОще едно.\n0:20 […]\n0:30 Три.'],
    ['two of them', 19, 21, 'Начало.\n0:10 […]\n0:30 Три.'],
    ['to the end', 31, 61, 'Начало.\n0:10 Едно.\nОще едно.\n0:20 Две.\n0:30 […]'],
  ])('leaves out the lines in which a moment is muted: %s', (_, from, to, left) => {
    expect(withoutMuted([PAGE], [{ from, to }])).toEqual([left]);
  });

  it('changes nothing where nothing is muted', () => {
    expect(withoutMuted([PAGE, '', '20:00 Край.'], [])).toEqual([PAGE, '', '20:00 Край.']);
    expect(withoutMuted(['', ''], [{ from: 0, to: 1200 }])).toEqual(['', '']);
  });

  it('leaves out everything if nothing tells when it is said', () => {
    expect(withoutMuted(['Едно.\nДве.'], [{ from: 50, to: 51 }])).toEqual([NOT_HEARD]);
  });

  it('leaves out both of two lines that are said in the same second', () => {
    const page = '0:10 Едно.\n0:10 Две.\n0:11 Три.';
    expect(withoutMuted([page], [{ from: 10, to: 11 }])).toEqual(['0:10 […]\n0:11 Три.']);
  });

  it('follows what is said from one page to the next', () => {
    const pages = ['0:10 Едно.\n9:50 Две.', '10:20 Три.\n19:00 Четири.', '', '30:00 Пет.'];
    expect(withoutMuted(pages, [{ from: 605, to: 606 }])).toEqual([
      '0:10 Едно.\n9:50 […]',
      ...pages.slice(1),
    ]);
    expect(withoutMuted(pages, [{ from: 1500, to: 1501 }])).toEqual([
      pages[0],
      '10:20 Три.\n19:00 […]',
      '',
      pages[3],
    ]);
    expect(withoutMuted(pages, [{ from: 595, to: 625 }])).toEqual([
      '0:10 Едно.\n9:50 […]',
      '10:20 […]\n19:00 Четири.',
      '',
      pages[3],
    ]);
  });

  it('takes what begins a page without a time for what is said from its first second on', () => {
    const pages = ['0:10 Едно.', 'Две.\n5:00 часа беше.\n10:30 Три.'];
    expect(withoutMuted(pages, [{ from: 599, to: 600 }])).toEqual(['0:10 […]', pages[1]]);
    expect(withoutMuted(pages, [{ from: 600, to: 601 }])).toEqual([pages[0], '[…]\n10:30 Три.']);
  });

  it('never makes a page longer than it can be', () => {
    const line = (second: number) => `0:${String(second).padStart(2, '0')} а`;
    const lines = Array.from({ length: 49 }, (_, second) => line(second)).join('\n');
    const page = `${lines}\n0:58 ${'б'.repeat(MOST_READ - lines.length - 13)}\n0:59 а`;
    const muted = Array.from({ length: 20 }, (_, at) => ({ from: at * 2, to: at * 2 + 1 }));
    expect(page).toHaveLength(MOST_READ);
    const [left = ''] = withoutMuted([page], muted);
    expect(left.length).toBeLessThanOrEqual(MOST_READ);
    expect(left.startsWith('0:00 […]\n0:01 а\n')).toBe(true);
    expect(left.endsWith('\n0:48 а')).toBe(true);
  });

  it('says nothing of a muted moment, and leaves out nothing else', async () => {
    const second = fc.integer({ min: 0, max: 1800 });
    await fc.assert(
      fc.property(
        fc.uniqueArray(second, { maxLength: 30 }),
        fc.array(fc.tuple(second, fc.integer({ min: 1, max: 60 })), { maxLength: 5 }),
        (seconds, wishes) => {
          const times = seconds.toSorted((one, other) => one - other);
          const moments = wishes.map(([from, length]) => ({ from, to: from + length }));
          const muted = momentsFrom(numbersOfMoments(moments));
          const text = times.map((at) => `${clockOf(at)} дума${String(at)}.`).join('\n');
          const shown = withoutMuted(pagesOfSpeech(text, 1800), muted);
          for (const [place, at] of times.entries()) {
            const to = times[place + 1] ?? Infinity;
            const isMuted = muted.some((moment) => moment.from < to && moment.to > at);
            const page = shown[Math.min(Math.floor(at / 600), 2)];
            expect(page?.includes(`дума${String(at)}.`)).toBe(!isMuted);
          }
        },
      ),
    );
  });
});

describe('strayTimeIn', () => {
  const MIDDLE = { seconds: 1500, from: 600, to: 1200 };
  const LAST = { seconds: 1500, from: 1200, to: 1500 };

  it.each([
    ['', MIDDLE],
    ['Без времена.\nВ 9:00 тръгнахме.', MIDDLE],
    ['10:00 Едно.\n10:00 Две.\nОще.\n19:59 Три.', MIDDLE],
    ['20:00 Едно.\n25:00 Край.', LAST],
  ])('finds none in "%s"', (text, page) => {
    expect(strayTimeIn(text, page)).toBeUndefined();
  });

  it.each([
    ['9:59 Едно.\n10:00 Две.', MIDDLE, 1],
    ['10:00 Едно.\n20:00 Две.', MIDDLE, 2],
    ['10:05 Едно.\nОще.\n10:04 Две.\n10:03 Три.', MIDDLE, 3],
    ['20:00 Едно.\n25:01 Две.', LAST, 2],
  ])('finds the first in "%s"', (text, page, line) => {
    expect(strayTimeIn(text, page)).toBe(line);
  });
});

describe('wrongOfSpeech', () => {
  it.each([
    ['', 60],
    ['Без времена.', 60],
    ['0:10 Едно.\n0:10 Две.\n1:00 Три.', 60],
    ['99:00 Никой още не знае колко е дълъг.', null],
  ])('finds nothing wrong in "%s"', (text, seconds) => {
    expect(wrongOfSpeech(text, seconds)).toBeUndefined();
  });

  it('finds the first line that is wrong', () => {
    expect(wrongOfSpeech('0:10 Едно.\nОще.\n0:09 Две.\n0:08 Три.', 60)).toEqual({
      why: 'back',
      line: 3,
    });
    expect(wrongOfSpeech('0:10 Едно.\n1:01 Две.', 60)).toEqual({ why: 'late', line: 2 });
  });

  it('takes no more on a page than it can hold', () => {
    const half = 'а'.repeat(MOST_READ / 2 - 1);
    expect(wrongOfSpeech(`${half}\n${half}`, null)).toBeUndefined();
    expect(wrongOfSpeech(`${half}\n${half}а`, null)).toEqual({ why: 'full', line: 2 });
    expect(wrongOfSpeech(`${half}\n10:00 ${half}`, null)).toBeUndefined();
    expect(wrongOfSpeech(`0:10 ${half}\n0:20 ${half}`, null)).toEqual({ why: 'full', line: 2 });
    // "1:15:00" is longer than what somebody typed.
    expect(wrongOfSpeech(`75:00 ${'а'.repeat(MOST_READ - 7)}`, null)).toEqual({
      why: 'full',
      line: 1,
    });
  });

  it('takes no more than anybody can say', () => {
    const page = 'а'.repeat(MOST_READ - 10);
    const text = Array.from({ length: 8 }, (_, place) => `${String(place * 10)}:00 ${page}`).join(
      '\n',
    );
    expect(wrongOfSpeech(text.slice(0, MOST_SPOKEN), null)).toBeUndefined();
    expect(wrongOfSpeech(text.slice(0, MOST_SPOKEN + 1), null)).toEqual({ why: 'long', line: 1 });
  });
});

describe('spokenWords', () => {
  it('knows the words without the times', () => {
    expect(spokenWords('0:10 Бабините Деветини\n0:20 и […]\n1 август', 1, 1)).toBe(
      ' бабините деветини и 1 август ',
    );
  });
});

describe('spokenExtractOf', () => {
  const PAGE =
    'Начало с билки.\n10:10 Бяла роза.\nЧервена роза и билки.\n10:30 Мащерка.\n9:00 часа.';
  const shown = (typed: string) => {
    const { second, extract } = spokenExtractOf(PAGE, 2, 3, wordsAsked(typed));
    return [second, extract.map(({ text, isFound }) => (isFound ? `<${text}>` : text)).join('')];
  };

  it.each([
    ['мащерка', 630, '<Мащерка>.'],
    ['билки', 600, 'Начало с <билки>.'],
    ['часа', 630, '9:00 <часа>.'],
    ['роза билки', 610, 'Червена <роза> и <билки>.'],
    ['роза', 610, 'Бяла <роза>.'],
    ['няма', 600, 'Начало с билки.'],
  ])('finds the line with most of "%s"', (typed, second, extract) => {
    expect(shown(typed)).toEqual([second, extract]);
  });

  it('counts a word once', () => {
    const text = '0:10 Роза, роза, роза.\n0:20 Роза и билки.';
    expect(spokenExtractOf(text, 1, 1, wordsAsked('роза билки')).second).toBe(20);
    const long = '0:10 роза и още много други неща\n0:20 роза, билки';
    expect(spokenExtractOf(long, 1, 1, wordsAsked('роза билки')).second).toBe(20);
  });
});
