import type { Extent, FileFault, FileType, PictureCopy } from '@rodnapamet/domain';

/** A copy that has been made and waits in a folder of the worker for its place in the storage. */
export interface Copy {
  readonly name: PictureCopy['name'] | 'sound';
  readonly type: 'image/webp' | 'audio/mp4';
  readonly path: string;
}

/** What we learn of a file while we make its copies. */
export type Measures =
  Extent | { readonly seconds: number; readonly wave: Uint8Array<ArrayBuffer> };

export type Converted =
  /** A book has neither, until its pages become pictures in step 5.5. */
  | { readonly copies: readonly Copy[]; readonly measures: Measures | undefined }
  | { readonly fault: Extract<FileFault, 'broken' | 'film' | 'too_large'> };

/** Makes what the pages show in place of a file that somebody has sent. */
export interface Converters {
  /**
   * Writes the copies into the folder, in which nothing else lies but the file. It fails only if something of ours
   * is broken. Everything that can be wrong with a file is an answer.
   */
  readonly convert: (task: {
    readonly path: string;
    readonly type: FileType;
    readonly folder: string;
    readonly signal: AbortSignal;
  }) => Promise<Converted>;
  /**
   * Tries our programs, and fails if they do not work. The answer is what a hostile file could do that takes one of
   * them over. On a server that has to be nothing.
   */
  readonly leaks: (signal: AbortSignal) => Promise<readonly string[]>;
}
