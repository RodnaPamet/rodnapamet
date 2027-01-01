// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mistakeIn, putTime, speechIn } from './speech.ts';

const WRONG = { back: 'B {line}', late: 'L {line}', full: 'F {line}', long: 'X', other: 'O' };

/** A field with the cursor where "|" stands in the text, or with all between two of them marked. */
function field(text: string) {
  const area = document.createElement('textarea');
  const whole = text.replaceAll('|', '');
  area.value = whole;
  area.setSelectionRange(
    text.indexOf('|'),
    whole.length - (text.length - 1 - text.lastIndexOf('|')),
  );
  return area;
}
const withTime = (text: string, second: number) => {
  const area = field(text);
  putTime(area, second);
  const at = area.selectionStart;
  expect(area.selectionEnd).toBe(at);
  return `${area.value.slice(0, at)}|${area.value.slice(at)}`;
};

describe('what is wrong in a text', () => {
  it('is told with the beginning of its line', () => {
    expect(mistakeIn('0:01 Да.\n0:09 Не.', { seconds: 10 }, WRONG)).toBeUndefined();
    expect(mistakeIn('0:09 Да.\n  0:01 Не.  ', { seconds: 10 }, WRONG)).toBe('B 0:01 Не.');
    const long = `0:11 ${'я '.repeat(40)}`;
    expect(mistakeIn(`0:01 Да.\n${long}`, { seconds: 10 }, WRONG)).toBe(
      `L 0:11 ${'я '.repeat(18).trimEnd()}…`,
    );
    expect(mistakeIn('я'.repeat(700_001), { seconds: 10 }, WRONG)).toBe('X');
  });
});

describe('a time', () => {
  it('stands at the beginning of a line, and the cursor behind it', () => {
    expect(withTime('|', 0)).toBe('0:00 |');
    expect(withTime('0:01 Да.|', 155)).toBe('0:01 Да.\n2:35 |');
    expect(withTime('0:01 Да.\n|Не.', 3_755)).toBe('0:01 Да.\n1:02:35 |Не.');
    expect(withTime('Да.\n|0:01| Не.', 9)).toBe('Да.\n0:09 | Не.');
  });
});

describe('a file with what is said', () => {
  it('is read in both writings that Bulgarian subtitles have', () => {
    const srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\nДобър ден.\r\n';
    expect(speechIn(new TextEncoder().encode(srt))).toBe('0:01 Добър ден.');
    // "Да." in windows-1251.
    expect(speechIn(new Uint8Array([0xc4, 0xe0, 0x2e]))).toBe('Да.');
    expect(speechIn(new Uint8Array())).toBe('');
  });
});
