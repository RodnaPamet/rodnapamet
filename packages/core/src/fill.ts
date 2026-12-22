/** Puts words in their places in one pass, so that braces in what somebody wrote stay as they are. */
export const fill = (template: string, words: Readonly<Record<string, string>>): string =>
  template.replaceAll(/\{(\w+)\}/gu, (place, name: string) => words[name] ?? place);
