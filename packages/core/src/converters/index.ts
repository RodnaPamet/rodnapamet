import type {
  Extent,
  FileFault,
  FileType,
  Heard,
  HiddenPlace,
  KeptName,
  MutedMoment,
  PartToHear,
} from '@rodnapamet/domain';

/** A copy that has been made and waits in a folder of the worker for its place in the storage. */
export interface Copy {
  readonly name: Exclude<KeptName, 'original'>;
  readonly type: 'image/webp' | 'audio/mp4';
  readonly path: string;
}

/** What we learn of a file while we make its copies. */
export type Measures =
  Extent | { readonly seconds: number; readonly wave: Uint8Array<ArrayBuffer> };

/** What can be wrong with a file, as far as our programs notice. */
export interface Faulty {
  readonly fault: Extract<FileFault, 'broken' | 'film' | 'locked' | 'too_large'>;
}

export type Converted = { readonly copies: readonly Copy[]; readonly measures: Measures } | Faulty;

interface Task {
  readonly path: string;
  /** For what the programs write, and for nothing else. */
  readonly folder: string;
  readonly signal: AbortSignal;
}

/** Makes what the pages show in place of a file that somebody has sent. */
export interface Converters {
  /**
   * Writes the copies into the folder. It fails only if something of ours is broken. Everything that can be wrong with a
   * file is an answer.
   */
  readonly convert: (
    task: Task & {
      readonly type: FileType;
      /** What no copy of a picture may show. */
      readonly hidden?: readonly HiddenPlace[];
      /** When the copy of a recording is silent. */
      readonly muted?: readonly MutedMoment[];
      /** Which page of a PDF becomes a picture. Without a number it is the first. */
      readonly page?: number;
    },
  ) => Promise<Converted>;
  /** Counts the pages of a PDF. It draws none of them, so it cannot tell whether that works. */
  readonly pagesOf: (task: Task) => Promise<{ readonly pages: number } | Faulty>;
  /**
   * Reads what is printed in Bulgarian in a picture of ours, line by line, as the program says it. What it cannot read
   * says nothing.
   */
  readonly read: (task: Task) => Promise<string>;
  /** Whether there is a program for {@link Converters.hear}. */
  readonly hears: boolean;
  /**
   * Writes down what is said in Bulgarian in a part of a recording of ours, with its times in the whole recording. A
   * part that it does not get done with says nothing. It fails if no program for that has been set up.
   */
  readonly hear: (task: Task & { readonly part: PartToHear }) => Promise<readonly Heard[]>;
  /**
   * Tries our programs, and fails if they do not work. The answer is what a hostile file could do that takes one of
   * them over. On a server that has to be nothing.
   */
  readonly leaks: (signal: AbortSignal) => Promise<readonly string[]>;
}
