/** Puts words in their places in one pass, so that braces in what somebody wrote stay as they are. */
export const fill = (template: string, words: Readonly<Record<string, string>>): string =>
  template.replaceAll(/\{(\w+)\}/gu, (_place, name: string) => {
    const word = words[name];
    // Better no letter, and an entry in "pnpm worker failures", than one with a hole in it.
    if (word === undefined) throw new Error(`A text has a place for "${name}" and gets none.`);
    return word;
  });
