/** So many points the picture of a recording has at the most. */
export const WAVE_POINTS = 400;

/** How loud a recording is from its beginning to its end. It is told piece by piece, as long as it may be. */
export interface Wave {
  /** The next samples of 16 bits. */
  readonly add: (samples: Int16Array) => void;
  /** How many samples there were. */
  readonly length: () => number;
  /**
   * From 0 for silence to 255 for the loudest moment of this recording, so that a quiet one can be seen as well.
   */
  readonly draw: () => Uint8Array<ArrayBuffer>;
}

/** Listens to a recording of which nobody knows yet how long it is. "step": how many samples go into one peak. */
export function waveOf(step: number): Wave {
  const peaks: number[] = [];
  let length = 0;
  return {
    add: (samples) => {
      for (const sample of samples) {
        const place = Math.floor(length / step);
        peaks[place] = Math.max(peaks[place] ?? 0, Math.abs(sample));
        length += 1;
      }
    },
    length: () => length,
    draw: () => {
      const points = new Uint8Array(Math.min(WAVE_POINTS, peaks.length));
      const loudest = peaks.reduce((most, peak) => Math.max(most, peak), 0);
      peaks.forEach((peak, place) => {
        const point = Math.floor((place * points.length) / peaks.length);
        points[point] = Math.max(points[point] ?? 0, Math.round((peak / (loudest || 1)) * 255));
      });
      return points;
    },
  };
}
