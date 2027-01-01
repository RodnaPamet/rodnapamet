import { describe, expect, it } from 'vitest';
import { type Heard, HEARD_AT_ONCE, partToHear, writeHeard } from './hearing.ts';
import { MOST_SPOKEN, wrongOfSpeech } from './transcript.ts';

const say = (begins: number, ends: number, text: string): Heard => ({ begins, ends, text });

describe('the part of a recording to which a program listens next', () => {
  it.each([
    [0, 90, { from: 0, to: 90 }],
    [0, 600, { from: 0, to: 600 }],
    [0, 601, { from: 0, to: 600 }],
    [590, 2000, { from: 590, to: 1190 }],
    [1999, 2000, { from: 1999, to: 2000 }],
    [2000, 2000, undefined],
  ])('after %i of %i seconds', (heard, seconds, part) => {
    expect(partToHear(heard, seconds)).toEqual(part);
  });

  it('is as long as a page of what is written down', () => {
    expect(HEARD_AT_ONCE).toBe(600);
  });
});

describe('what a program writes down of a recording', () => {
  const first = { from: 0, to: 600 };

  it('has a line for everything that is said without a pause, with its time', () => {
    const heard = [say(0.4, 3.2, 'Добър ден.'), say(64.9, 70, 'Роден съм в Жеравна.')];
    expect(writeHeard('', heard, { from: 0, to: 90 }, 90)).toEqual({
      text: '0:00 Добър ден.\n1:04 Роден съм в Жеравна.',
      until: 90,
    });
  });

  it('comes under what it has written down before', () => {
    const heard = [say(3601.5, 3604, 'И така.')];
    const part = { from: 3600, to: 3700 };
    expect(writeHeard('0:01 Здравейте.', heard, part, 3700)?.text).toBe(
      '0:01 Здравейте.\n1:00:01 И така.',
    );
  });

  it('is nothing where nobody speaks', () => {
    expect(writeHeard('', [], first, 2000)).toEqual({ text: '', until: 599 });
    expect(writeHeard('0:01 Ехо.', [say(5, 6, ' \n ')], first, 600)).toEqual({
      text: '0:01 Ехо.',
      until: 600,
    });
  });

  it('is clean: one line stays one line, without signs that nobody sees', () => {
    const { text } =
      writeHeard('', [say(1, 2, ' Бай\u0000 \u200bГаньо \n\n тръгна ')], first, 600) ?? {};
    expect(text).toBe('0:01 Бай Ганьо тръгна');
  });

  it('holds no number by which the state knows somebody', () => {
    const { text } =
      writeHeard('', [say(1, 9, 'Номерът ми е 7523169263, пиши.')], first, 600) ?? {};
    expect(text).not.toContain('7523169263');
    expect(text).toContain('пиши.');
  });

  it('ends in a pause, so that no word is cut in two', () => {
    const heard = [say(1, 580.5, 'Едно.'), say(583.1, 590, 'Две.'), say(591.5, 600, 'Три')];
    // At 591 nobody speaks. The third sentence goes on after the part, so the next part begins before it.
    expect(writeHeard('', heard, first, 2000)).toEqual({
      text: '0:01 Едно.\n9:43 Две.',
      until: 591,
    });
  });

  it('may end where one sentence ends and where another one begins', () => {
    expect(writeHeard('', [say(1, 500, 'Едно.'), say(500, 600, 'Две')], first, 2000)).toEqual({
      text: '0:01 Едно.',
      until: 500,
    });
  });

  it('ends with the part if somebody speaks through half of it without a pause', () => {
    const heard = [say(300, 600, 'Дълго изречение')];
    expect(writeHeard('', heard, first, 2000)).toEqual({
      text: '5:00 Дълго изречение',
      until: 600,
    });
    const later = { from: 1000, to: 1600 };
    expect(writeHeard('', [say(1300, 1600, 'Още')], later, 2000)?.until).toBe(1600);
    expect(writeHeard('', [say(1301, 1600, 'Още')], later, 2000)).toEqual({
      text: '',
      until: 1301,
    });
  });

  it('leaves nothing out where the recording ends', () => {
    expect(writeHeard('', [say(500, 600, 'Край.')], first, 600)).toEqual({
      text: '8:20 Край.',
      until: 600,
    });
  });

  it('is no text if it is more than anybody can say', () => {
    const before = Array.from(
      { length: 70 },
      (_, page) => `${String(page * 10)}:00 ${'а'.repeat(9_990)}`,
    );
    const text = before.join('\n');
    const part = { from: 43_000, to: 43_200 };
    expect(wrongOfSpeech(text, 43_200)).toBeUndefined();
    expect(
      writeHeard(text, [say(43_100, 43_110, 'а'.repeat(MOST_SPOKEN - text.length))], part, 43_200),
    ).toBeUndefined();
  });
});
