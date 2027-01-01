import { describe, expect, it } from 'vitest';
import { makeEgn } from '../testing/egn.ts';
import { MOST_READ, pageText, readingOf } from './reading.ts';

describe('what a program has read on a page', () => {
  it('keeps its lines and at most one empty one between them', () => {
    const raw = '  Протоколъ № 5 \r\n\r\n\n \nДнесъ, 3\u00a0мартъ,\tсе  събраха\n\f';

    expect(readingOf(raw)).toEqual({
      text: 'Протоколъ № 5\n\nДнесъ, 3 мартъ, се събраха',
      hidesNumber: false,
    });
  });

  it('begins a line at each sign that programs use for it', () => {
    const signs = ['\n', '\u000b', '\f', '\r\n', '\u2028', '\u2029'];

    expect(signs.map((sign) => readingOf(`Бели${sign}ца`).text)).toEqual(
      signs.map(() => 'Бели\nца'),
    );
  });

  it('loses signs that nobody sees', () => {
    expect(readingOf('сел\u0000о\u202e Бели\u00ad\ufeff\u200bца').text).toBe('село Белица');
  });

  it('joins a letter and the mark above it', () => {
    expect(readingOf('и\u0306').text).toBe('й');
  });

  it('gets the old letters back', () => {
    expect(readingOf('Въ цвЪта на младъ човЬкъ').text).toBe('Въ цвѣта на младъ човѣкъ');
  });

  it('holds no personal number, and tells that there was one', () => {
    const egn = makeEgn(1975, 1, 2, 1);

    expect(readingOf(`Иван Петров, ЕГН ${egn.slice(0, 6)} ${egn.slice(6)}, Белица`)).toEqual({
      text: 'Иван Петров, ЕГН [ЕГН], Белица',
      hidesNumber: true,
    });
    expect(readingOf('Тел. 0888123456').hidesNumber).toBe(false);
  });

  it('is nothing on an empty page', () => {
    expect(readingOf(' \n\f')).toEqual({ text: '', hidesNumber: false });
  });

  it('has an end', () => {
    expect(readingOf('а'.repeat(MOST_READ + 1)).text).toHaveLength(MOST_READ);
  });
});

it('keeps what somebody has typed as it is, also words that a program would have misread', () => {
  expect(pageText('  цвЪта на\u0000   младъ \r\n\n\n\nчовѣкъ  \n')).toBe(
    'цвЪта на младъ\n\nчовѣкъ',
  );
});
