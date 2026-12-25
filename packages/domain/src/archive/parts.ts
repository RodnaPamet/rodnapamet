/**
 * Every part of a file but the last is this long. The storages ask for at least five mebibytes. The
 * fingerprint of a file depends on it, so it never changes: an app of last year still sends such parts.
 */
export const PART_SIZE = 8 * 1024 * 1024;

/** For so many parts one can ask for addresses at once. */
export const MOST_PARTS_AT_ONCE = 10;

/** So many days a file waits for its next part. Then we give it up. */
export const UPLOAD_DAYS = 14;

export interface Part {
  /** The first one is 1. */
  readonly number: number;
  readonly size: number;
}

/** The parts of a file, in order. */
export function partsOf(size: number, partSize = PART_SIZE): readonly Part[] {
  return Array.from({ length: Math.ceil(size / partSize) }, (_, before) => ({
    number: before + 1,
    size: Math.min(partSize, size - before * partSize),
  }));
}

/** Which parts still have to come. One of the wrong size has to come again. */
export function missingParts(
  size: number,
  there: readonly Part[],
  partSize = PART_SIZE,
): readonly Part[] {
  const sizes = new Map(there.map((part) => [part.number, part.size]));
  return partsOf(size, partSize).filter((part) => sizes.get(part.number) !== part.size);
}
