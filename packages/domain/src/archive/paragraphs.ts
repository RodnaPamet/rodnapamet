/** "The other half of this word is on the next line." Old print also has the last two for it. */
const DIVIDED = /\p{L}[-\u2010\u00ac=]$/u;

/** What is written with a hyphen anyway: "по-голям", "най-после". */
const KEEPS_ITS_HYPHEN = /(?:^|\P{L})(?:по|най)[-\u2010\u00ac=]$/iu;

/** A line that ends before this part of the longest one ends there for a reason. */
const WHOLE_LINE = 2 / 3;

/**
 * The text of a page as one reads it aloud: the lines of a paragraph become one, and the words divided between them
 * whole again. A short line still ends where it does on the page, so verses, lists and headings stay what they are.
 */
export function paragraphsOf(text: string): readonly string[] {
  const longest = text.split('\n').reduce((most, { length }) => Math.max(most, length), 0);
  return text
    .split(/\n{2,}/u)
    .map((lines) => joined(lines.split('\n'), longest * WHOLE_LINE))
    .filter((paragraph) => paragraph !== '');
}

function joined(lines: readonly string[], whole: number): string {
  return lines.reduce((before, line, index) => {
    const last = lines[index - 1] ?? '';
    if (DIVIDED.test(last) && /^\p{L}/u.test(line)) {
      const isOneWord = /^\p{Ll}/u.test(line) && !KEEPS_ITS_HYPHEN.test(last);
      return `${before.slice(0, -1)}${isOneWord ? '' : '-'}${line}`;
    }
    return `${before}${last.length < whole ? '\n' : ' '}${line}`;
  });
}
