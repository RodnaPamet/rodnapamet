/** What broke, in a form that can be kept and logged. */
export interface Broken {
  readonly name: string;
  readonly at: readonly string[];
  readonly cause?: Broken;
}

/**
 * What kind of mistake happened and where. The text of the mistake is left out, because it may quote
 * what somebody wrote.
 */
export function whereItBroke(error: unknown): Broken {
  if (!(error instanceof Error)) return { name: typeof error, at: [] };
  // The stack begins with the text, which may have lines of its own that look like places.
  const at = (error.stack ?? '')
    .replace(error.message, '')
    .split('\n')
    .filter((line) => /^\s+at .*(?::\d+:\d+|<anonymous>)\)?$/u.test(line))
    .slice(0, 8)
    .map((line) => line.trim());
  return {
    name: error.name,
    at,
    ...(error.cause !== undefined && { cause: whereItBroke(error.cause) }),
  };
}
