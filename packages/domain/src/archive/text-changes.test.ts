import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { textChanges, textWith, type TextChange } from './text-changes.ts';

const PAGE = ['ПѢСНИ', 'отъ нашня край', '', 'Събрани отъ единъ', 'учитель'];
const page = (changes: Readonly<Record<number, string>> = {}) =>
  PAGE.map((line, index) => changes[index] ?? line).join('\n');

/** Texts of a few lines of which many are the same, so that everything happens that can. */
const text = fc
  .array(fc.constantFrom('а', 'б', 'в', ''), { maxLength: 12 })
  .map((lines) => lines.join('\n'));

/** Puts the changes into the text that they were made in. */
function changed(before: string, changes: readonly TextChange[]): string {
  const lines = before.split('\n');
  for (const { at, before: gone, after } of changes.toReversed()) {
    expect(lines.slice(at, at + gone.length)).toEqual(gone);
    lines.splice(at, gone.length, ...after);
  }
  return lines.join('\n');
}

describe('what was changed in a text', () => {
  it('is told by the lines that differ', () => {
    expect(textChanges(page(), page({ 1: 'отъ нашия край' }))).toEqual([
      { at: 1, before: ['отъ нашня край'], after: ['отъ нашия край'] },
    ]);
    expect(textChanges('а\nб\nв\nг', 'а\nв\nд\nг')).toEqual([
      { at: 1, before: ['б'], after: [] },
      { at: 3, before: [], after: ['д'] },
    ]);
    expect(textChanges('', 'а')).toEqual([{ at: 0, before: [''], after: ['а'] }]);
  });

  it('is nothing between a text and itself', async () => {
    await fc.assert(
      fc.property(text, (same) => {
        expect(textChanges(same, same)).toEqual([]);
      }),
    );
  });

  it('leads from the one to the other, whatever they are', async () => {
    await fc.assert(
      fc.property(text, text, (before, after) => {
        const changes = textChanges(before, after);
        expect(changed(before, changes)).toBe(after);
        expect(textWith(before, changes)).toBe(after);
      }),
    );
  });

  it('names no line as gone and come at once', async () => {
    await fc.assert(
      fc.property(text, text, (one, other) => {
        for (const { before, after } of textChanges(one, other)) {
          expect(before.length + after.length).toBeGreaterThan(0);
          expect(before.filter((line) => after.includes(line))).toEqual([]);
        }
      }),
    );
  });

  it('is everything if two long texts have too little in common', () => {
    const long = (word: string) => Array.from({ length: 2001 }, (_, line) => `${word} ${line % 7}`);
    const [before, after] = [long('един'), [...long('друг'), 'един 3']];
    expect(textChanges(before.join('\n'), after.join('\n'))).toEqual([{ at: 0, before, after }]);
  });
});

describe('what two people have changed in the same text', () => {
  const mergedText = (base: string, one: string, other: string) =>
    textWith(base, textChanges(base, one), textChanges(base, other));

  it('goes together if they are different lines, also next to each other', () => {
    const [one, other] = [page({ 1: 'отъ нашия край' }), page({ 0: 'ПѢСНИ.', 3: 'Събралъ единъ' })];
    const both = page({ 0: 'ПѢСНИ.', 1: 'отъ нашия край', 3: 'Събралъ единъ' });
    expect(mergedText(page(), one, other)).toBe(both);
    expect(mergedText(page(), other, one)).toBe(both);
  });

  it('counts once if both have changed the same in the same way', () => {
    const [one, other] = [page({ 0: 'Песни', 1: 'от нашия' }), page({ 1: 'от нашия' })];
    expect(mergedText(page(), one, other)).toBe(one);
    expect(mergedText('а', 'а\nб\nв', 'а\nб\nв')).toBe('а\nб\nв');
  });

  it('does not go together if they want the same line in two ways', () => {
    expect(mergedText(page(), page({ 1: 'от нашия' }), page({ 1: 'отъ нашия' }))).toBeUndefined();
    expect(mergedText('а\nб\nв', 'а\nв', 'а\nд\nв')).toBeUndefined();
    expect(mergedText('а\nб\nв\nг', 'а\nг', 'а\nб\nд\nг')).toBeUndefined();
  });

  it('does not go together if nobody can tell which new lines come first', () => {
    expect(mergedText('а\nв', 'а\nб\nв', 'а\nг\nв')).toBeUndefined();
    expect(mergedText('а\nв', 'а\nб\nв', 'а\nб\nг\nв')).toBeUndefined();
    expect(mergedText('а\nв', 'а\nб\nв', 'а\nг')).toBeUndefined();
    expect(mergedText('а\nв', 'б\nв', 'а\nг\nв')).toBeUndefined();
  });

  it('is what the one has changed if the other has changed nothing', async () => {
    await fc.assert(
      fc.property(text, text, (base, wanted) => {
        expect(mergedText(base, base, wanted)).toBe(wanted);
        expect(mergedText(base, wanted, base)).toBe(wanted);
        expect(mergedText(base, wanted, wanted)).toBe(wanted);
      }),
    );
  });

  it('is the same whoever comes first', async () => {
    await fc.assert(
      fc.property(text, text, text, (base, one, other) => {
        expect(mergedText(base, one, other)).toBe(mergedText(base, other, one));
      }),
    );
  });
});
