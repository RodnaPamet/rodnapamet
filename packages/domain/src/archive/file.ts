import type { ItemKind } from './item.ts';

export type FileKind = 'pdf' | 'picture' | 'sound';

/** How each type of file is written by other programs, and how the names of such files end. */
interface TypeFacts {
  readonly kind: FileKind;
  readonly endings: readonly string[];
  readonly alsoCalled?: readonly string[];
}

const TYPES = {
  'image/jpeg': {
    kind: 'picture',
    endings: ['jpg', 'jpeg', 'jpe', 'jfif'],
    alsoCalled: ['image/jpg', 'image/pjpeg'],
  },
  'image/png': { kind: 'picture', endings: ['png'], alsoCalled: ['image/x-png'] },
  'image/heic': { kind: 'picture', endings: ['heic'], alsoCalled: ['image/heic-sequence'] },
  'image/heif': { kind: 'picture', endings: ['heif'], alsoCalled: ['image/heif-sequence'] },
  'image/webp': { kind: 'picture', endings: ['webp'] },
  'image/tiff': { kind: 'picture', endings: ['tif', 'tiff'], alsoCalled: ['image/x-tiff'] },
  'application/pdf': { kind: 'pdf', endings: ['pdf'], alsoCalled: ['application/x-pdf'] },
  'audio/mpeg': {
    kind: 'sound',
    endings: ['mp3'],
    alsoCalled: ['audio/mp3', 'audio/x-mp3', 'audio/mpeg3'],
  },
  'audio/mp4': {
    kind: 'sound',
    endings: ['m4a', 'm4b'],
    alsoCalled: ['audio/m4a', 'audio/x-m4a', 'audio/mp4a-latm'],
  },
  'audio/aac': { kind: 'sound', endings: ['aac'], alsoCalled: ['audio/x-aac', 'audio/aacp'] },
  'audio/wav': {
    kind: 'sound',
    endings: ['wav'],
    alsoCalled: ['audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
  },
  'audio/ogg': {
    kind: 'sound',
    endings: ['ogg', 'oga', 'opus'],
    alsoCalled: ['audio/opus', 'application/ogg'],
  },
  'audio/flac': { kind: 'sound', endings: ['flac'], alsoCalled: ['audio/x-flac'] },
  'audio/amr': { kind: 'sound', endings: ['amr'], alsoCalled: ['audio/3gpp'] },
  'audio/webm': { kind: 'sound', endings: ['weba'] },
} as const satisfies Record<string, TypeFacts>;

/** The types that we take. A telephone or an old program may know them by another name: see fileTypeOf(). */
export type FileType = keyof typeof TYPES;

export const FILE_TYPES = Object.keys(TYPES) as readonly FileType[];

const FILMS = 'mp4 m4v mov avi mkv wmv mpg mpeg mts m2ts 3gp 3g2 webm flv vob'.split(' ');

export const isFileType = (type: string): type is FileType => Object.hasOwn(TYPES, type);

const FILMS_KEPT = { 'video/mp4': ['mp4', 'm4v'], 'video/quicktime': ['mov', 'qt'] } as const;

/**
 * The films that people made for the old site. Nobody can send one here, so it is no type that we take. We keep
 * them as what they are, and play their sound.
 */
export type FilmType = keyof typeof FILMS_KEPT;

/** Of what type a file is that lies with us. */
export type KeptType = FileType | FilmType;

export const isFilm = (type: string): type is FilmType => Object.hasOwn(FILMS_KEPT, type);

/** What we do with a file. For us a film is a sound, because that is all we play of it. */
export const fileKindOf = (type: KeptType): FileKind => (isFilm(type) ? 'sound' : TYPES[type].kind);

/**
 * What kind of file somebody has chosen. Browsers often do not know a type, such as that of the pictures
 * that an iPhone takes, and some call a sound a film. Then the ending of the name decides. We take no films
 * for now, and whoever brings one hears that instead of "unknown file".
 */
export function fileTypeOf({
  type,
  name,
}: {
  readonly type: string;
  readonly name: string;
}): FileType | 'film' | undefined {
  const [called = ''] = type.toLowerCase().split(';');
  const ending = endingOf(name);
  const facts: readonly (readonly [FileType, TypeFacts])[] = FILE_TYPES.map((one) => [
    one,
    TYPES[one],
  ]);
  const known =
    facts.find(([one, { alsoCalled }]) => one === called || alsoCalled?.includes(called)) ??
    facts.find(([, { endings }]) => endings.includes(ending));
  if (known) return known[0];
  return called.startsWith('video/') || FILMS.includes(ending) ? 'film' : undefined;
}

const endingOf = (name: string): string => name.toLowerCase().split('.').slice(1).at(-1) ?? '';

/** Of what type a file from the old site is, by its name. Nobody has ever written down more of it. */
export function keptTypeOf(name: string): KeptType | undefined {
  const type = fileTypeOf({ type: '', name });
  if (type !== 'film') return type;
  const isNamed = (endings: readonly string[]) => endings.includes(endingOf(name));
  return Object.keys(FILMS_KEPT)
    .filter(isFilm)
    .find((film) => isNamed(FILMS_KEPT[film]));
}

const MEBIBYTE = 1024 * 1024;

export const LARGEST_FILE: Readonly<Record<FileKind, number>> = {
  picture: 50 * MEBIBYTE,
  pdf: 500 * MEBIBYTE,
  sound: 500 * MEBIBYTE,
};

/** Which files an item of each kind can have, and how many. */
export const FILES_OF: Readonly<
  Record<ItemKind, { readonly kinds: readonly FileKind[]; readonly most: number }>
> = {
  // The photograph and its back, where people wrote who is on it.
  photo: { kinds: ['picture'], most: 2 },
  album: { kinds: ['picture'], most: 200 },
  document: { kinds: ['picture', 'pdf'], most: 100 },
  book: { kinds: ['picture', 'pdf'], most: 500 },
  audio: { kinds: ['sound'], most: 10 },
  map: { kinds: ['picture', 'pdf'], most: 10 },
};

export const MOST_FILES = Math.max(...Object.values(FILES_OF).map(({ most }) => most));

export type WrongOfFile = 'size' | 'type';

/** What keeps a file from belonging to an item of this kind. */
export function wrongOfFile(
  kind: ItemKind,
  { type, size }: { readonly type: KeptType; readonly size: number },
): WrongOfFile | undefined {
  const fileKind = fileKindOf(type);
  if (!FILES_OF[kind].kinds.includes(fileKind)) return 'type';
  return size >= 1 && size <= LARGEST_FILE[fileKind] ? undefined : 'size';
}

/**
 * Where a file is. We wait for its parts, then our programs look at it, and they find that it is ready or
 * refuse it.
 */
export const FILE_STATES = ['awaited', 'arrived', 'ready', 'refused'] as const;

export type FileState = (typeof FILE_STATES)[number];

const NEXT: Readonly<Record<FileState, readonly FileState[]>> = {
  awaited: ['arrived'],
  arrived: ['ready', 'refused'],
  ready: [],
  refused: [],
};

export const canFileMove = (from: FileState, to: FileState): boolean => NEXT[from].includes(to);

/**
 * Why we refuse a file that has arrived.
 *
 * - `incomplete`: it is not the one that was announced, to the last byte. It can be sent again.
 * - `wrong_type`: it is no picture, sound or PDF, or another one of these than was announced.
 * - `film`: we take no films for now.
 * - `harmful`: the virus scanner has found something in it.
 * - `broken`: it begins as it should, but no program can open it.
 * - `locked`: it opens only with a password.
 * - `too_large`: it is small enough as a file, but has more points or pages than our programs can hold.
 */
export const FILE_FAULTS = [
  'incomplete',
  'wrong_type',
  'film',
  'harmful',
  'broken',
  'locked',
  'too_large',
] as const;

export type FileFault = (typeof FILE_FAULTS)[number];

/** What an item has to know of its files before anybody can look at it. */
export interface ItemFile {
  readonly type: string;
  readonly size: number;
  readonly state: FileState;
}

/**
 * Whether an item of this kind can be sent with these files. There must be one at least, and all of them
 * must have arrived. The kind can have changed after they were chosen.
 */
export const areFilesOf = (kind: ItemKind, files: readonly ItemFile[]): boolean =>
  files.length > 0 &&
  files.length <= FILES_OF[kind].most &&
  files.every(
    ({ type, size, state }) =>
      ['arrived', 'ready'].includes(state) &&
      (isFileType(type) || isFilm(type)) &&
      wrongOfFile(kind, { type, size }) === undefined,
  );
