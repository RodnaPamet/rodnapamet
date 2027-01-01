import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { paragraphsOf } from './paragraphs.ts';

describe('the paragraphs of a page', () => {
  it('make the lines of the page into one, and divided words whole', () => {
    const page = [
      'Селото лежи въ полите на планината и е осно-',
      'вано отъ преселници, които дошли тукъ преди',
      'двеста години.',
      '',
      'Днесъ то има едно училище и една черква.',
    ].join('\n');

    expect(paragraphsOf(page)).toEqual([
      'Селото лежи въ полите на планината и е основано отъ преселници, които дошли тукъ преди двеста години.',
      'Днесъ то има едно училище и една черква.',
    ]);
  });

  it.each([
    ['Това е по-\nголямо', 'Това е по-голямо'],
    ['отъ Горна Най-\nстарата', 'отъ Горна Най-старата'],
    ['отиде въ Горно-\nОряховица', 'отиде въ Горно-Оряховица'],
    ['старото село=\nто', 'старото селото'],
    ['топо-\nлата', 'тополата'],
  ])('know which hyphen belongs to the word: %j', (lines, expected) => {
    expect(paragraphsOf(lines)).toEqual([expected]);
  });

  it('leave a dash between words alone', () => {
    expect(paragraphsOf('Той рече само едно -\nче ще се върне.')).toEqual([
      'Той рече само едно - че ще се върне.',
    ]);
  });

  it('leave verses and headings as they are', () => {
    const page = [
      'ГЛАВА ПЪРВА',
      'Много години по-късно дядо ми разказваше на всички внуци своята песен:',
      'Тръгнала Рада за вода,',
      'за вода, за студена.',
    ].join('\n');

    expect(paragraphsOf(page)).toEqual([page.replace('песен:\n', 'песен: ')]);
  });

  it('are none when there is nothing on the page', () => {
    expect(paragraphsOf('')).toEqual([]);
    expect(paragraphsOf('\n\n')).toEqual([]);
  });

  it('lose nothing but the hyphens of divided words', async () => {
    const line = fc.stringMatching(/^[а-яА-Я .,-]{0,30}$/u);
    const signs = (text: string) => text.replace(/[\s-]/gu, '');

    await fc.assert(
      fc.property(fc.array(line, { maxLength: 8 }), (lines) => {
        const text = lines.join('\n');
        expect(signs(paragraphsOf(text).join(''))).toBe(signs(text));
      }),
    );
  });
});
