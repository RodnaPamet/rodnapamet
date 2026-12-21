/** One line in the log for each request. It has no address, no member and nothing that was sent. */
export interface RequestRecord {
  readonly requestId: string;
  /** As in the contract, so without the ids that were asked for. */
  readonly route: string;
  readonly status: number;
  readonly milliseconds: number;
  readonly refusal?: string;
  readonly broken?: Broken;
}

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
  const at = (error.stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /u.test(line))
    .slice(0, 8)
    .map((line) => line.trim());
  return {
    name: error.name,
    at,
    ...(error.cause !== undefined && { cause: whereItBroke(error.cause) }),
  };
}

/** One JSON object on each line, which every collector of logs understands. */
export const writeRecord = (record: RequestRecord) => {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...record })}\n`);
};
