import axe from 'axe-core';

/**
 * What axe finds wrong in a part of a page, one line each. It can not see colours here: contrast is
 * tested with the tokens, and in a real browser.
 */
export async function accessibilityProblems(part: Element): Promise<string[]> {
  const { violations } = await axe.run(part, {
    // These rules look at a whole page. Tests of pages switch them on by passing the document.
    rules: {
      region: { enabled: part === document.documentElement },
      'color-contrast': { enabled: false },
    },
    resultTypes: ['violations'],
  });
  return violations.flatMap(({ id, help, nodes }) =>
    nodes.map(({ html }) => `${id}: ${help}: ${html}`),
  );
}
