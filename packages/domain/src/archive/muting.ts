/** A stretch of a recording that nobody but its contributor shall hear, in whole seconds from its beginning. */
export interface MutedMoment {
  readonly from: number;
  readonly to: number;
}

/** What nobody else shall hear in one of the recordings of an interview. */
export interface MutedInFile {
  readonly file: string;
  readonly moments: readonly MutedMoment[];
}

/** In one recording. Whoever has more to mute has recorded a conversation that is not for the archive. */
export const MOST_MUTED = 100;

/**
 * The same moments as numbers in a row, as the database keeps them: two for each, in the order of the recording. Those
 * that touch each other are one, so there is only one way to write the same silence.
 */
export function numbersOfMoments(moments: readonly MutedMoment[]): readonly number[] {
  const numbers: number[] = [];
  for (const { from, to } of moments.toSorted((one, other) => one.from - other.from)) {
    const end = numbers.at(-1);
    if (end === undefined || from > end) numbers.push(from, to);
    else numbers[numbers.length - 1] = Math.max(end, to);
  }
  return numbers;
}

export function momentsFrom(numbers: readonly number[]): readonly MutedMoment[] {
  const moments: MutedMoment[] = [];
  for (let at = 0; at + 1 < numbers.length; at += 2) {
    const [from = 0, to = 0] = numbers.slice(at, at + 2);
    moments.push({ from, to });
  }
  return moments;
}

/**
 * The wave as everybody sees it: flat where nobody hears anything. "seconds" is the length of the recording to the
 * nearest one, so a point may lie a little beside its place, and the second before and after a moment are flat too.
 */
export function waveWithout(
  wave: Uint8Array,
  seconds: number,
  moments: readonly MutedMoment[],
): number[] {
  const points = wave.length;
  return Array.from(wave, (loudness, at) => {
    const isMuted = moments.some(
      ({ from, to }) =>
        (at + 1) * seconds > (from - 1) * points && at * seconds < (to + 1) * points,
    );
    return isMuted ? 0 : loudness;
  });
}

/**
 * What cannot be in what somebody wants to mute, as "muted.0.moments". "files": how long each recording of the
 * interview is, if we have looked at it already. Its last second may have begun when it ends.
 */
export function wrongOfMuted(
  muted: readonly MutedInFile[],
  files: ReadonlyMap<string, number | null>,
): string[] {
  const seen = new Set<string>();
  return muted.flatMap(({ file, moments }, place) => {
    const length = files.get(file) ?? undefined;
    const isKnown = length !== undefined && !seen.has(file);
    seen.add(file);
    if (!isKnown) return [`muted.${String(place)}.file`];
    const isPossible =
      moments.length <= MOST_MUTED &&
      moments.every(({ from, to }) => from >= 0 && from < to && from < length && to <= length + 1);
    return isPossible ? [] : [`muted.${String(place)}.moments`];
  });
}
