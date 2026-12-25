/** Puts words in their places. They can be a number, a role or a day. */
export const filled = (text: string, words: Readonly<Record<string, string | number>>): string =>
  Object.entries(words).reduce(
    (all, [name, word]) => all.replaceAll(`{${name}}`, () => String(word)),
    text,
  );
