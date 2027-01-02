import type { Part } from '@rodnapamet/domain';
import type { WaitingFile } from './files.ts';

/**
 * Where files wait that somebody sends, until we have looked at them. Browsers and telephones send the
 * parts of a file straight to this storage, so they do not pass through the site. Nothing in it is shown
 * to anybody.
 */
export interface Quarantine {
  /** Begins to wait for the parts of a file, and tells the number under which the storage does so. */
  readonly begin: (key: string, type: string) => Promise<string>;
  /**
   * An address for this part. Whoever has it can send exactly this part there with PUT, for an hour, and
   * nothing else.
   */
  readonly address: (upload: Upload, part: Part) => Promise<string>;
  /** The parts that have arrived, or nothing if the storage does not wait for this file (any more). */
  readonly parts: (upload: Upload) => Promise<readonly ArrivedPart[] | undefined>;
  /** Makes one file of the parts. It is no mistake if that is done already, so that it can be tried again. */
  readonly finish: (upload: Upload, parts: readonly ArrivedPart[]) => Promise<void>;
  /** No longer waits, and forgets the parts. It is no mistake if there are none. */
  readonly giveUp: (upload: Upload) => Promise<void>;
  /** Puts a file of ours there in one piece. One that is already there under this key is replaced. */
  readonly put: (key: string, file: WaitingFile) => Promise<void>;
  /** How long a finished file is, or nothing if there is none. */
  readonly size: (key: string) => Promise<number | undefined>;
  /** What is in a finished file, piece by piece, or nothing if there is none. */
  readonly read: (key: string) => Promise<AsyncIterable<Uint8Array> | undefined>;
  /** Removes a finished file. It is no mistake if there is none. */
  readonly remove: (key: string) => Promise<void>;
  /** Everything for whose parts the storage waits. */
  readonly unfinished: () => AsyncIterable<Upload & { readonly since: Date }>;
  /** Every finished file. */
  readonly finished: () => AsyncIterable<{ readonly key: string; readonly since: Date }>;
}

export interface Upload {
  readonly key: string;
  /** The number that begin() has told. */
  readonly id: string;
}

export interface ArrivedPart extends Part {
  /** What the storage calls this part. It wants to hear it again at the end. */
  readonly tag: string;
}

/** For so long an address for a part can be used. Somebody with a slow line needs minutes for a part. */
export const ADDRESS_MINUTES = 60;

/** All files wait in this folder. */
export const INCOMING = 'incoming';
