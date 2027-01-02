/** Looks for known harmful programs in what somebody sends. */
export interface Scanner {
  /**
   * Whether there is one in it. It fails whenever it is not sure, so that nobody takes a file for harmless
   * because the scanner was away.
   */
  readonly isHarmful: (content: AsyncIterable<Uint8Array>, signal: AbortSignal) => Promise<boolean>;
  /** From when the newest thing is that it knows. Yesterday's list does not find what came up today. */
  readonly knowsUntil: (signal: AbortSignal) => Promise<Date>;
}

/**
 * The file with which everybody tries whether a scanner looks at all (eicar.org). It does no harm, and
 * every scanner reports it. It is in two pieces, so that none of them reports this one.
 */
export const TEST_FILE = Buffer.from(
  ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR', '-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'].join(''),
);

/**
 * Whether this scanner knows harmful files from others. One that has lost its list of them answers as
 * politely as ever, and lets everything pass.
 */
export async function isAwake(scanner: Scanner, signal: AbortSignal): Promise<boolean> {
  const harmless = Buffer.from('Nobody has to be afraid of this.');
  return (
    (await scanner.isHarmful(only(TEST_FILE), signal)) &&
    !(await scanner.isHarmful(only(harmless), signal))
  );
}

/** A single piece as a stream. */
// eslint-disable-next-line @typescript-eslint/require-await -- What waits for nothing is a stream as well.
export async function* only(piece: Uint8Array): AsyncGenerator<Uint8Array> {
  yield piece;
}
