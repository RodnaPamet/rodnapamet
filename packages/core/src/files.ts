/**
 * Where pictures, recordings and books are kept. Nothing here shows a file to anybody: who may see
 * what is decided before this is asked.
 */
export interface FileStore {
  /**
   * Keeps a new file. Nothing is ever replaced: a second file under the same key is refused with
   * FileExists, so an original stays what it was.
   */
  readonly put: (key: string, file: KeptFile) => Promise<void>;
  /** The file, or nothing if there is none. */
  readonly read: (key: string) => Promise<KeptFile | undefined>;
  /** Removes the file. It is no mistake if there is none, so that this can be tried again. */
  readonly remove: (key: string) => Promise<void>;
}

export interface KeptFile {
  readonly bytes: Uint8Array;
  /** Such as "image/jpeg". */
  readonly type: string;
}

export class FileExists extends Error {
  override readonly name = 'FileExists';

  constructor() {
    super('There is a file under this key already, and files are never replaced.');
  }
}

const PART = '[a-z0-9]+(?:-[a-z0-9]+)*';
const KEY = new RegExp(`^${PART}(?:/${PART})+$`, 'u');

/**
 * Keys are made by our own code from words and ids, such as "originals/0197…". The name a file had
 * on somebody's phone is never part of one: it may tell who is on the picture.
 */
export function checkedKey(key: string): string {
  if (key.length > 200 || !KEY.test(key)) {
    throw new Error('A key is made of small letters, digits, "-" and at least one "/".');
  }
  return key;
}

/** A type in a form that can be sent to a browser as it is. */
export function checkedType(type: string): string {
  if (!/^[a-z]+\/[a-z0-9.+-]{1,100}$/u.test(type)) throw new Error('This is not a type of file.');
  return type;
}
